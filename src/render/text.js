/** Pure text layout: raw source -> pages of glyph positions.
 *
 * Preserves the raw dialogue source and every token rawIndex (two approved
 * Pack-1 tutorial icon letters are corrected at tokenization: ROP1-B163/B164).
 * Controls: `;` newline (line height 15); `&` white, `|` #e39c54,
 * `{` #ddc566, `}` #d6b082, `$` #4b4b4b, `\` #0d00ce zero-width;
 * `#` and `^` are ordinary glyphs. Letters `a`..`i` are embedded help
 * icons (c/RPT1 children 0..8) — never drawn as letters here; the
 * integrator supplies icon metrics/pixels.
 *
 * Native wrap (HF_DrawTextAnchorH3 0x47ccc ASCII / 0x47f30 Korean):
 * inclusive occupied extent, NOT advance — ASCII/icons `pen + 6`,
 * Korean `pen + 10` must fit `width`. Newline/wrap spacing is 15px in
 * every textbox mode (0x47cf8/0x47f58/0x47f98/0x48048/0x48328/0x48398).
 *
 * Icon asymmetry (@0x48480..0x484ec vs HF_GetByteLenPrintable): page
 * splits use the printable width 7 for icons (ordinary ASCII), while
 * in-page draw rewraps the raw page range with the real image width
 * and pixel offset -3 (icon drawn at pixelPen - 3, anchor 9; logical
 * pen += imageWidth). Only literal ';' forces a draw newline.
 * The two widths are never collapsed: pagination first with printable
 * metrics, then each page range is rewrapped with draw metrics.
 *
 * Standard dialogue: width 218, max 3 lines per page; fullscreen mode1
 * pages hold floor(385/17) = 22 printable lines rendered 15px apart;
 * centered mode2 uses width 218 with max 2 lines (scene geometry owned
 * separately). Overflow paginates, never dropped; the caller advances
 * pages on user input. No canvas, no I/O. Fully deterministic.
 */

export const TEXT_COLORS = Object.freeze({
  '&': '#ffffff',
  '|': '#e39c54',
  '{': '#ddc566',
  '}': '#d6b082',
  $: '#4b4b4b',
  '\\': '#0d00ce',
});

export const DEFAULT_COLOR = '#ffffff';
export const LINE_HEIGHT = 15;
export const DIALOGUE_WIDTH = 218;
export const DIALOGUE_MAX_LINES = 3;
/** Fullscreen textbox mode1: floor(385/17) printable lines, rendered 15px apart. */
export const MODE1_MAX_LINES = 22;
export const MODE1_PAGE_HEIGHT = 385;
export const MODE1_PAGE_DIVISOR = 17;
/** Centered textbox mode2 geometry (scene owner fixes placement). */
export const MODE2_WIDTH = 218;
export const MODE2_MAX_LINES = 2;
export const ICON_LETTERS = 'abcdefghi';
/** Draw-width fallback when exact c/RPT1 image widths are unknown (provisional). */
export const ICON_DEFAULT_ADVANCE = 11;
/** Native printable width for icons (HF_GetByteLenPrintable: ordinary ASCII). */
export const ICON_PRINTABLE_ADVANCE = 7;
/** Native icon draw offset: drawn at pixelPen - 3 (@0x4848c). */
export const ICON_PIXEL_OFFSET = 3;
/** Inclusive occupied extents for the native wrap rule. */
export const ASCII_EXTENT = 6;
export const KOREAN_EXTENT = 10;
export const KOREAN_FALLBACK_ADVANCE = 11;
export const ASCII_FALLBACK_ADVANCE = 7;

/** 'a'..'i' -> 0..8, else -1. */
export function iconIndexForLetter(ch) {
  if (typeof ch !== 'string' || [...ch].length !== 1) return -1;
  const i = ICON_LETTERS.indexOf(ch);
  return i;
}

function isIconLetter(ch) {
  return iconIndexForLetter(ch) >= 0;
}

// Approved ROP1-B119 (S09-V01, round 10): the APK maps a-i to help icons in every H3 string (HF_DrawTextAnchorH3 0x47e20..0x484ec); the port draws a-i as t/RFTE Latin glyphs in map-51 op37 studio dialogue lines 196/197/200/201.
export const STUDIO_ROMANISED_MAP_ID = 51;
export const STUDIO_ROMANISED_TEXT_IDS = Object.freeze([196, 197, 200, 201]);

// Approved ROP1-B163 (S20-V01): HF_DrawTextAnchorH3 0x47e20..0x47e2c (cmp #8, bls 0x48480)
// maps 'a'..'i' to c/RPT1 children 0..8; the APK's shipped mf/_FILE_M_00 string 86
// embeds 'f' (c/RPT1[5], character-file icon) for the cursor-mode toggle, the port
// lays that inline icon out as 'd' (c/RPT1[3], cursor-toggle icon) instead.
// Approved ROP1-B164 (S20-V02): the APK's mf/_FILE_M_106 string 36 embeds 'i'
// (c/RPT1[8], sub-menu cancel arrow) where the choice screen's MENU soft key is
// 'b' (c/RPT1[1], 30x9; keyword 49 in i/RDI6_touch names 'b'); the port lays
// that inline icon out as 'b' instead.
// S09-V02: that 30px MENU replacement would overhang the text column (x 229..233) under the native 7px-icon wrap test, so layoutDrawSlice uses its real advance and wraps it to the next line.
// Approved ROP1-B296 (S19-V02): the shipped string writes an extraneous space
// and consonant postposition after the icon ('단축아이콘 b 이나' after B164)
// where keyword 49 writes 'b나' and string 62 writes '단축아이콘 b로'; the
// port serves '단축아이콘 b나' with the combined entry.
export const APPROVED_TUTORIAL_ICON_TEXT = Object.freeze([
  Object.freeze({
    approvedId: 'ROP1-B163',
    mapId: 0,
    textId: 86,
    source: '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 f: 아이템 사용 상태의 커서-조사 커서의 전환.;단축 아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    from: '단축 아이콘 f:',
    to: '단축 아이콘 d:',
  }),
  Object.freeze({
    approvedId: 'ROP1-B164 + ROP1-B296',
    mapId: 106,
    textId: 36,
    source: '{[SYSTEM : 선택지]&;;최대 세 가지의 선택지 중 하나를 골라 진행. 선택 대기 중에는 단축아이콘 i 이나 f,g 단축아이콘을 눌러 캐릭터와 키워드 참고 가능.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    from: '단축아이콘 i 이나',
    to: '단축아이콘 b나',
  }),
]);

/**
 * Approved Pack-1 tutorial icon-letter corrections (ROP1-B163/B164).
 * Applies only to the exact shipped string of the named map/text id, and only
 * when packId is 1. Omitted mapId/textId still match by exact source text so
 * callers without dialogue identity (corpus layout) see the same correction.
 */
export function approvedTutorialIconText(rawText, {
  packId = 1,
  mapId = null,
  textId = null,
} = {}) {
  if (packId !== 1 || typeof rawText !== 'string') return rawText;
  for (const fix of APPROVED_TUTORIAL_ICON_TEXT) {
    if (rawText !== fix.source) continue;
    const idMatch = mapId === fix.mapId && textId === fix.textId;
    const idOmitted = mapId === null && textId === null;
    if (!idMatch && !idOmitted) continue;
    return rawText.replace(fix.from, fix.to);
  }
  return rawText;
}

// Approved ROP1-B292 (S19-02): the APK serves the shipped mf/_FILE_M_105 /
// mf/_FILE_M_106 second-cycle opening strings verbatim via EventMgr_getString
// 0x35280, including four misspelled words; the port serves the standard
// spellings for those map/text ids only.
export const APPROVED_OPENING_TEXT = Object.freeze([
  Object.freeze({
    approvedId: 'ROP1-B292',
    mapId: 105,
    textId: 15,
    source: '마음이 동한다.;이런 느낌은 오랫만이다.',
    fixes: Object.freeze([Object.freeze(['오랫만이다', '오랜만이다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B292',
    mapId: 105,
    textId: 19,
    source: '}낚시대를 꺼내어 두 손으로 잡고 무릎으로 부러뜨려 버렸다.&',
    fixes: Object.freeze([Object.freeze(['낚시대를', '낚싯대를'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B292',
    mapId: 105,
    textId: 21,
    source: '}부러진 낚시대를 던져버린 남자는 주머니에 손을 꽂고 휘파람을 불며 저택으로 향했다.&',
    fixes: Object.freeze([Object.freeze(['낚시대를', '낚싯대를'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B292',
    mapId: 106,
    textId: 14,
    source: '게다가 초대라는 것도 영 수상하고, 오란다고 다 온 댁들도 어딘가 캥기는 게 있겠지.',
    fixes: Object.freeze([Object.freeze(['캥기는', '켕기는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B292 + ROP1-B293',
    mapId: 105,
    textId: 10,
    source: '뭣하러 저런 폭싹 무너지려는 건물에 들어가는거야.',
    fixes: Object.freeze([
      Object.freeze(['폭싹', '폭삭']),
      Object.freeze(['들어가는거야', '들어가는 거야']),
    ]),
  }),
  // Approved ROP1-B293 (S19-03): the APK serves the shipped spacing in the
  // first-cycle and second-cycle opening dialogue verbatim; the port serves
  // the standard spacing for those map/text ids only.
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 52,
    source: '}아무래도 초대를 받은 건 나와 승아만이 아닌 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['아닌 듯 하다', '아닌 듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 54,
    source: '좋지 않은 일 때문이란 걸 알텐데요.',
    fixes: Object.freeze([Object.freeze(['알텐데요', '알 텐데요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 62,
    source: '{[SYSTEM : 키워드 파일(2/2)]&;;단축아이콘 b로 메뉴를 연 뒤 세번째의 [키워드 파일] 항목에서 확인할 수 있다.;단축아이콘 g;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    fixes: Object.freeze([Object.freeze(['세번째의', '세 번째의'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 9,
    source: '}불안해 하는 승아를 곁눈질하며 몸을 일으켰다.&',
    fixes: Object.freeze([Object.freeze(['불안해 하는', '불안해하는'])]),
  }),
  // Approved ROP1-B293 (S19-03) and ROP1-B331 (S19-V01): the APK serves
  // the shipped spacing verbatim; the port serves the standard spacing
  // for this map/text id only.
  Object.freeze({
    approvedId: 'ROP1-B293 + ROP1-B331',
    mapId: 105,
    textId: 3,
    source: '비는 쳐오고 인적없는 길에서 차는 퍼지고.. 짜증난다. 짜증나.',
    fixes: Object.freeze([
      Object.freeze(['인적없는', '인적 없는']),
      // Approved ROP1-B331 (S19-V01): the APK serves '짜증난다. 짜증나.'
      // solid; the port serves the spaced standard '짜증 난다. 짜증 나.'.
      Object.freeze(['짜증난다. 짜증나.', '짜증 난다. 짜증 나.']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 105,
    textId: 6,
    source: '..끊는다고 했었지. 이제 안하던 짓은 절대 하지 말아야겠구만. 사절이다. 사절이야.',
    fixes: Object.freeze([Object.freeze(['안하던', '안 하던'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 105,
    textId: 14,
    source: '..한 두 녀석이 들어가는 게 아니다 이거지.',
    fixes: Object.freeze([Object.freeze(['한 두 녀석이', '한두 녀석이'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 6,
    source: '아무래도 우리가 정신을 잃은 건 가스 때문인 듯 해.',
    fixes: Object.freeze([Object.freeze(['듯 해.', '듯해.'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 17,
    source: '}듣자하니 초대를 받은 건 나와 승아만이 아닌 듯 하다.&',
    fixes: Object.freeze([
      Object.freeze(['듣자하니', '듣자 하니']),
      Object.freeze(['아닌 듯 하다', '아닌 듯하다']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 21,
    source: '그런 말 함부로 하는 사람은 짭새 뿐이었지.',
    fixes: Object.freeze([Object.freeze(['짭새 뿐이었지', '짭새뿐이었지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 26,
    source: '서로들 도와가며 헤쳐나가는 수 밖엔 없겠군.',
    fixes: Object.freeze([Object.freeze(['수 밖엔', '수밖엔'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 32,
    source: '몸쓰는 일은 그쪽이 하고, 난 머리를 쓰겠다 이거지.',
    fixes: Object.freeze([Object.freeze(['몸쓰는', '몸 쓰는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293',
    mapId: 106,
    textId: 34,
    source: '{[SYSTEM : 2회차 이후(1/2)]&;;새로운 등장인물 [하무열]이 등장함.;사건의 진상을 밝히고 이 곳에서 빠져나갈 수 있음.;바뀐 대화 내용과 새로 등장하는 키워드에 유념하며 진행.',
    fixes: Object.freeze([Object.freeze(['이 곳에서', '이곳에서'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B293 + ROP1-B297',
    mapId: 106,
    textId: 38,
    source: '{[SYSTEM : 2회차 키워드(2/3)]&;;이 때는 키워드의 제목만 볼 수 있으며 내용은 [미입수 키워드]로 표시됨.; 키워드를 입수하면 내용 확인이 가능해지며 선택지나 진행에 따라 얻을 수 없는 키워드도 있음.',
    fixes: Object.freeze([
      Object.freeze(['이 때는', '이때는']),
      // Approved ROP1-B297 (S19-V03): the stray space after the line break.
      Object.freeze(['표시됨.; 키워드를', '표시됨.;키워드를']),
    ]),
  }),
  // Approved ROP1-B297 (S19-V03): the APK serves these opening strings
  // verbatim; the port serves the standard spacing for those map/text ids only.
  Object.freeze({
    approvedId: 'ROP1-B297',
    mapId: 105,
    textId: 2,
    source: '망할 자식들 잡아 넣는 게 재밌지 내 팔자에 무슨 낚시냐고.',
    fixes: Object.freeze([Object.freeze(['잡아 넣는', '잡아넣는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B297',
    mapId: 105,
    textId: 20,
    source: '개똥같은 낚시, 내 평생 다시 하나 봐라.',
    fixes: Object.freeze([Object.freeze(['개똥같은', '개똥 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B297',
    mapId: 105,
    textId: 25,
    source: '피차 아까운 시간낭비는 이쯤 하지.',
    fixes: Object.freeze([Object.freeze(['시간낭비는', '시간 낭비는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B297',
    mapId: 105,
    textId: 30,
    source: '}너희는;살아있을 자격이 없다.&',
    fixes: Object.freeze([Object.freeze(['살아있을', '살아 있을'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B297',
    mapId: 106,
    textId: 7,
    source: '정신 차려보니 다 죽은 듯이 자고 있더라고.',
    fixes: Object.freeze([Object.freeze(['차려보니', '차려 보니'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B297',
    mapId: 106,
    textId: 8,
    source: '몸에 지닌 휴대폰이나 연락할 수단들도 몽땅 사라져버렸어.',
    fixes: Object.freeze([Object.freeze(['사라져버렸어.', '사라져 버렸어.'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B297',
    mapId: 106,
    textId: 16,
    source: '}남자는 무엇이 신나는지 몸을 흔들며 소리죽여 웃었다.&',
    fixes: Object.freeze([Object.freeze(['소리죽여', '소리 죽여'])]),
  }),
  // Approved ROP1-B294 (S19-04): the APK serves map 106 string 35 verbatim
  // via EventMgr_getString 0x35280, naming '[2회차 재시작]'; the port serves
  // '[2회차 재도전]' like the drawn menu option (NewGameSub_Render 0x598d0).
  Object.freeze({
    approvedId: 'ROP1-B294',
    mapId: 106,
    textId: 35,
    source: '{[SYSTEM : 2회차 이후(2/2)]&;;메인 메뉴의 [불러오기]에 [2회차 재시작] 항목이 추가되어 2회차 처음부터 재도전이 가능해짐.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    fixes: Object.freeze([Object.freeze(['[2회차 재시작]', '[2회차 재도전]'])]),
  }),
  // Approved ROP1-B295 (S19-V01): the APK serves map 106 string 63 verbatim
  // via EventMgr_getString 0x35280 with '[SYSTEM : 퀵 세이브]' while keyword
  // 79 is titled '퀵세이브'; the port heads the tutorial '퀵세이브'.
  Object.freeze({
    approvedId: 'ROP1-B295',
    mapId: 106,
    textId: 63,
    source: '{[SYSTEM : 퀵 세이브]&;;메뉴를 따로 열지 않고 게임 화면상에서 저장할 수 있다.;단축아이콘 h;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    fixes: Object.freeze([Object.freeze(['퀵 세이브', '퀵세이브'])]),
  }),
  // Approved ROP1-B300 (S20-01): the APK EventMgr_getString 0x35280 serves
  // '왠만하면'/'왠만한'/'왠 보드지' verbatim; the port serves '웬만하면'/
  // '웬만한'/'웬 보드지' (same glyph advance, no break moves).
  Object.freeze({
    approvedId: 'ROP1-B300',
    mapId: 10,
    textId: 13,
    source: '왠만하면 일행과 떨어지지 않는 게 좋지 않겠습니까.',
    fixes: Object.freeze([Object.freeze(['왠만하면', '웬만하면'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B300',
    mapId: 31,
    textId: 106,
    source: '{왠만하면 돌아가시죠?..&',
    fixes: Object.freeze([Object.freeze(['왠만하면', '웬만하면'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B300',
    mapId: 32,
    textId: 68,
    source: '하지만 스위치가 너무 빡빡해서 왠만한 사람이 힘을 줘서는..',
    fixes: Object.freeze([Object.freeze(['왠만한', '웬만한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B300',
    mapId: 51,
    textId: 167,
    source: '갑자기 왠 보드지?!',
    fixes: Object.freeze([Object.freeze(['왠 보드지', '웬 보드지'])]),
  }),
  // Approved ROP1-B301 (S20-02): the APK EventMgr_getString 0x35280 and
  // KeywordData_getDsc 0x4a840 serve '여러가지'/'몇가지'/'알수 없는'
  // verbatim; the port serves the spaced standard ('여러 가지', '몇 가지',
  // '알 수 없는') for the named ids only (page counts unchanged, measured).
  Object.freeze({
    approvedId: 'ROP1-B301',
    mapId: 33,
    textId: 97,
    source: '}무열씨와 함께 이곳을 헤쳐 오며 여러가지 힌트를 듣고 보았다.&',
    fixes: Object.freeze([Object.freeze(['여러가지', '여러 가지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B301',
    mapId: 103,
    textId: 12,
    source: '보이는 여러가지가 일단 의심을 갖게 하는군요.',
    fixes: Object.freeze([Object.freeze(['여러가지', '여러 가지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B301',
    mapId: 118,
    textId: 71,
    source: '모종의 사정으로 제목을 바꾸게 되었고, 여러가지 후보군이 경쟁을 벌였었죠.',
    fixes: Object.freeze([Object.freeze(['여러가지', '여러 가지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B301 + ROP1-B321',
    mapId: 118,
    textId: 72,
    source: '그 중 몇가지를 소개해 볼까 합니다.',
    fixes: Object.freeze([Object.freeze(['몇가지', '몇 가지']),
      Object.freeze(['그 중 ', '그중 '])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B301',
    mapId: 51,
    textId: 121,
    source: '}알수 없는 말을 중얼거리며 승아(의 탈을 쓴 모그님)는 사라져갔다.&',
    fixes: Object.freeze([Object.freeze(['알수 없는', '알 수 없는'])]),
  }),
  // Approved ROP1-B302 (S20-03): the APK EventMgr_getString 0x35280 serves
  // '오랫만'/'안되.'/'윗층'/'-던지'/'맞추면' verbatim; the port serves
  // '오랜만'/'안돼.'/'위층'/'-든지'/'맞히면' (map 22 string 60 unreachable,
  // left as shipped). M102#77 keeps its shipped 3-line breaks exactly (same
  // glyph count, measured; '안 돼.' would push '.' to the start of line 2).
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 112,
    textId: 2,
    source: '여러분 안녕! 오랫만입니다.',
    fixes: Object.freeze([Object.freeze(['오랫만', '오랜만'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 102,
    textId: 77,
    source: '지금 우리가 서로를 믿지 못해서는 안되. 승아 너도 봤잖아. 사람들의 놀라고 힘들어하는 표정..',
    fixes: Object.freeze([Object.freeze(['안되.', '안돼.'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 7,
    textId: 20,
    source: '}홀은 윗층보다 공간이 넓어 보인다.&',
    fixes: Object.freeze([Object.freeze(['윗층보다', '위층보다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 7,
    textId: 22,
    source: '}윗층의 좁고 막힌 방들은 폐소공포증인 나와 승아에겐 너무 힘든 시련이었기에...',
    fixes: Object.freeze([Object.freeze(['윗층의', '위층의'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 24,
    textId: 48,
    source: '}손전등을 끄고 윗층으로 올라갔다.&',
    fixes: Object.freeze([Object.freeze(['윗층으로', '위층으로'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 9,
    textId: 57,
    source: '어딘가에 감시카메라가 있다던지, 비밀통로가 있다던지 해서..',
    fixes: Object.freeze([Object.freeze(['감시카메라가 있다던지, 비밀통로가 있다던지', '감시카메라가 있다든지, 비밀통로가 있다든지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 111,
    textId: 16,
    source: '..게다가 없었다가 생긴 벽의 열쇠라던지.. 생각할수록 이상해.',
    fixes: Object.freeze([Object.freeze(['열쇠라던지', '열쇠라든지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 117,
    textId: 87,
    source: '마음에 안 들면 쏴 죽이시던지 네 마음대로 하세요.',
    fixes: Object.freeze([Object.freeze(['쏴 죽이시던지', '쏴 죽이시든지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 50,
    textId: 83,
    source: '{정리하지. 내가 내는 문제의 정답을 맞추면 내보내 주지.&',
    fixes: Object.freeze([Object.freeze(['맞추면', '맞히면'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B302',
    mapId: 118,
    textId: 19,
    source: '물론이지, 내가 내는 문제를 맞추면 나가게 해 주지.',
    fixes: Object.freeze([Object.freeze(['맞추면', '맞히면'])]),
  }),
  // Approved ROP1-B303 (S20-04): the APK EventMgr_getString 0x35280 serves
  // map 0 string 44 '헤어진' verbatim; the port serves '해어진' (same glyph
  // count, no break moves).
  Object.freeze({
    approvedId: 'ROP1-B303',
    mapId: 0,
    textId: 44,
    source: '}군데군데 헤어진 낡은 가죽 소파다. 오랫동안 사용하지 않아 먼지가 부옇게 쌓여 있다.&',
    fixes: Object.freeze([Object.freeze(['헤어진', '해어진'])]),
  }),
  // Approved ROP1-B304 (S20-05): the APK EventMgr_getString 0x35280 serves
  // '-이예요' after a final consonant and '-던가'/'-던 말던' for alternatives
  // verbatim; the port serves '-이에요' and '-든가'/'-든 말든' for those ids
  // only (same glyph counts, no break moves). Map 109 string 110
  // ('있다던가', retrospective) is left as shipped.
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 114,
    textId: 29,
    source: '무슨 일이예요!!',
    fixes: Object.freeze([Object.freeze(['일이예요', '일이에요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 16,
    textId: 51,
    source: '무슨 일이예요?',
    fixes: Object.freeze([Object.freeze(['일이예요', '일이에요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 32,
    textId: 36,
    source: '무슨 일이예요!',
    fixes: Object.freeze([Object.freeze(['일이예요', '일이에요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 33,
    textId: 28,
    source: '무슨 일이예요!?',
    fixes: Object.freeze([Object.freeze(['일이예요', '일이에요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 0,
    textId: 70,
    source: '나가려면 어떻게든 수를 생각해야 하는 건 사실이예요.',
    fixes: Object.freeze([Object.freeze(['사실이예요', '사실이에요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304 + ROP1-B322',
    mapId: 111,
    textId: 44,
    source: '내려가는 계단이예요. 이리로 가야 할 거 같은데.. 가진 열쇠나 도구같은 건?',
    fixes: Object.freeze([Object.freeze(['계단이예요', '계단이에요']),
      Object.freeze(['도구같은', '도구 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 29,
    textId: 2,
    source: '..기계장치가 많은 방이예요.',
    fixes: Object.freeze([Object.freeze(['방이예요', '방이에요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 16,
    textId: 21,
    source: '...그래요. 내가 그 정은영이예요.',
    fixes: Object.freeze([Object.freeze(['정은영이예요', '정은영이에요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 32,
    textId: 88,
    source: '..이 박스, 열던가 부수던가 해야겠어.',
    fixes: Object.freeze([Object.freeze(['열던가 부수던가', '열든가 부수든가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304',
    mapId: 50,
    textId: 94,
    source: '..태현아, 총이라던가 칼이라던가 가진 거 없어..?',
    fixes: Object.freeze([Object.freeze(['총이라던가 칼이라던가', '총이라든가 칼이라든가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B304 + ROP1-B319',
    mapId: 1,
    textId: 55,
    source: '어느정도 들어올려야 장갑을 아래 끼우던 말던 할텐데.',
    fixes: Object.freeze([Object.freeze(['끼우던 말던', '끼우든 말든']),
      Object.freeze(['어느정도', '어느 정도']),
      Object.freeze(['할텐데', '할 텐데'])]),
  }),
  // Approved ROP1-B305 (S20-V01): the APK EventMgr_getString 0x35280 serves
  // map 20 string 10 '불어 있다' verbatim; the port serves '붙어 있다'
  // (same glyph width, 2-line wrap kept).
  Object.freeze({
    approvedId: 'ROP1-B305',
    mapId: 20,
    textId: 10,
    source: '}스피커를 떼어낸 뒤쪽에 낯선 물건이 불어 있다.&',
    fixes: Object.freeze([Object.freeze(['불어 있다', '붙어 있다'])]),
  }),
  // Approved ROP1-B306 (S20-V02): the APK EventMgr_getString 0x35280 serves
  // map 111 string 27 '꺼내에' verbatim; the port serves '꺼내어' (same
  // 2-line wrap, measured).
  Object.freeze({
    approvedId: 'ROP1-B306 + ROP1-B320 + ROP1-B321',
    mapId: 111,
    textId: 27,
    source: '}다시 작은 병을 꺼내에 입에 댔지만 아무 것도 나오지 않는 듯 했다.',
    fixes: Object.freeze([Object.freeze(['꺼내에', '꺼내어']),
      Object.freeze(['듯 했다', '듯했다']),
      Object.freeze(['아무 것', '아무것'])]),
  }),
  // Approved ROP1-B307 (S20-V03): the APK EventMgr_getString 0x35280 and
  // KeywordData_getDsc 0x4a840 serve '아랫쪽' verbatim; the port serves
  // '아래쪽' (same glyph width, line breaks kept).
  Object.freeze({
    approvedId: 'ROP1-B307',
    mapId: 30,
    textId: 9,
    source: '}글자의 아랫쪽에 작게 [검은 물 밑으로]라고 쓰여 있다.&',
    fixes: Object.freeze([Object.freeze(['아랫쪽에', '아래쪽에'])]),
  }),
  // Approved ROP1-B308 (S20-V04): the APK EventMgr_getString 0x35280 serves
  // map 33 string 52 '열띈' verbatim; the port serves '열띤' (single line kept).
  Object.freeze({
    approvedId: 'ROP1-B308',
    mapId: 33,
    textId: 52,
    source: '}변조된 목소리에 열띈 흥분이 묻어났다.&',
    fixes: Object.freeze([Object.freeze(['열띈', '열띤'])]),
  }),
  // Approved ROP1-B309 (S20-V05): the APK EventMgr_getString 0x35280 serves
  // map 118 string 93 '바래요' verbatim; the port serves '바라요' (same
  // glyph width, 2-line wrap kept).
  Object.freeze({
    approvedId: 'ROP1-B309',
    mapId: 118,
    textId: 93,
    source: '여러분들도 이 제목과 내용 모두에 만족하셨기를 바래요.',
    fixes: Object.freeze([Object.freeze(['바래요', '바라요'])]),
  }),
  // Approved ROP1-B315 (S20-01): the APK EventMgr_getString 0x35280 serves
  // map 50 string 129 '정답을 맞췄' and map 118 string 35 '답을 맞췄'
  // verbatim; the port serves '정답을 맞혔' / '답을 맞혔' (same glyph count,
  // wraps keep lines, like ROP1-B302).
  Object.freeze({
    approvedId: 'ROP1-B315',
    mapId: 50,
    textId: 129,
    source: '자, 정답을 맞췄으니 이제 우릴 내보내줘!',
    fixes: Object.freeze([Object.freeze(['정답을 맞췄', '정답을 맞혔'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B315 + ROP1-B365',
    mapId: 118,
    textId: 35,
    source: '소 뒷걸음질치다 개구리를 밟는다더니, 눈치없는 녀석들이 용케 답을 맞췄군.',
    fixes: Object.freeze([
      Object.freeze(['답을 맞췄', '답을 맞혔']),
      // Approved ROP1-B365 (S20-04): the APK serves '눈치없는'; the port serves '눈치 없는'.
      Object.freeze(['눈치없는', '눈치 없는']),
    ]),
  }),
  // Approved ROP1-B316 (S20-02): the APK EventMgr_getString 0x35280 serves
  // map 108 string 49 '후회속에서 ... 하길 바래.' verbatim; the port serves
  // '후회 속에서 ... 하길 바라.' (the wish is '바라' not '바래', like
  // ROP1-B309; the inner '고통스러워 하길' join is ROP1-B321).
  Object.freeze({
    approvedId: 'ROP1-B316 + ROP1-B321',
    mapId: 108,
    textId: 49,
    source: '이젠 네 차례야. 후회속에서 영원히 고통스러워 하길 바래.',
    fixes: Object.freeze([Object.freeze(['후회속에서', '후회 속에서']),
      Object.freeze(['바래.', '바라.']),
      Object.freeze(['고통스러워 하길', '고통스러워하길'])]),
  }),
  // Approved ROP1-B317 (S20-03): the APK EventMgr_getString 0x35280 serves
  // '배개', '헤메려면', '쳐박혀', '되뇌이며', '뭉게질', '요컨데', '말예요'
  // verbatim; the port serves the standard spellings for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B317',
    mapId: 10,
    textId: 49,
    source: '}흰 커버의 배개가 놓여 있다.&',
    fixes: Object.freeze([Object.freeze(['배개', '베개'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317',
    mapId: 10,
    textId: 50,
    source: '..배개 밑에 이런 것이..',
    fixes: Object.freeze([Object.freeze(['배개', '베개'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317',
    mapId: 10,
    textId: 51,
    source: '}배개 아래에 가늘고 짧은 쇠막대가 숨겨져 있었다.&',
    fixes: Object.freeze([Object.freeze(['배개', '베개'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317',
    mapId: 28,
    textId: 24,
    source: '}안에 종이를 채운 배개다. 뒤져보았지만 별다른 건 없었다.&',
    fixes: Object.freeze([Object.freeze(['배개', '베개'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317 + ROP1-B319',
    mapId: 102,
    textId: 31,
    source: '시간감각이 없어서 그렇지 벌써 밤이긴 할거야. 계속 헤메려면 잠깐 쉬는 게 좋을지도?',
    fixes: Object.freeze([Object.freeze(['헤메려면', '헤매려면']),
      Object.freeze(['할거야', '할 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317 + ROP1-B321',
    mapId: 47,
    textId: 13,
    source: '}무열씨가 저 쪽 구석에 쳐박혀 기절했다.&',
    fixes: Object.freeze([Object.freeze(['쳐박혀', '처박혀']),
      Object.freeze(['저 쪽', '저쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317',
    mapId: 110,
    textId: 35,
    source: '}조용히 되뇌이며 재차 잠을 청했다.&',
    fixes: Object.freeze([Object.freeze(['되뇌이며', '되뇌며'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317 + ROP1-B319',
    mapId: 103,
    textId: 45,
    source: '}우리는 절대 아이를 죽도록 방치하지 않았다고, 손톱이 빠지고 손가락이 뭉게질때까지 최선을 다했노라고 초대장을 보낸 이에게 말하려 했다.&',
    fixes: Object.freeze([Object.freeze(['뭉게질', '뭉개질']),
      Object.freeze(['질때까지', '질 때까지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317',
    mapId: 5,
    textId: 55,
    source: '흠..요컨데 다희씨는 누군가를 혓바닥으로 죽음에 이르게 했다는 말이군.',
    fixes: Object.freeze([Object.freeze(['요컨데', '요컨대'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B317 + ROP1-B319',
    mapId: 1,
    textId: 72,
    source: '군대 있을 때 다 배운건데, 내가 중대장 하던 시절에 말예요-',
    fixes: Object.freeze([Object.freeze(['말예요', '말이에요']),
      Object.freeze(['운건데', '운 건데'])]),
  }),
  // Approved ROP1-B318 (S20-04): the APK EventMgr_getString 0x35280 and
  // CSV_getText 0x4a7a4 serve non-standard loanwords ('캐비넷', '메세지',
  // '블럭', '리모콘', '알콜', '도어락', '에어콘', '플래쉬', '컨셉', '오마쥬',
  // '계란후라이', '싸이코') verbatim; the port serves the standard
  // spellings for those map/text ids only ('도어록' with no space keeps
  // every box, including map 25 #31).
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 1,
    textId: 34,
    source: '자, 이걸 밀고 캐비넷을 열어봐요. 어서!',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 1,
    textId: 37,
    source: '}쇠뭉치를 치우자, 본래 열려있던 캐비넷 문이 스르르 벌어졌다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 1,
    textId: 57,
    source: '}닫힌 캐비넷 앞을 큰 쇠뭉치가 막고 있다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 1,
    textId: 58,
    source: '캐비넷 안을 보고 싶은데..',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 1,
    textId: 63,
    source: '}철제 캐비넷이다. 아래쪽의 쇠뭉치에 문이 막혀서 열어볼 수 없다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 9,
    source: '}캐비넷 뒤에서 꺼낸 열쇠를 구멍에 꽂아 돌렸다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B365',
    mapId: 5,
    textId: 14,
    source: '}빈 캐비넷이다.;열린 틈새로 둘러보았지만 쓸모있는 걸 찾을 수 없었다.&',
    fixes: Object.freeze([
      Object.freeze(['캐비넷', '캐비닛']),
      // Approved ROP1-B365 (S20-04): the APK serves '쓸모있는'; the port serves '쓸모 있는'.
      Object.freeze(['쓸모있는', '쓸모 있는']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 34,
    source: '}..캐비넷일까?&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 75,
    source: '그렇다면.. 표시된 위치는 캐비넷이 있는 쪽인데요.',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B358',
    mapId: 5,
    textId: 77,
    source: '아무리봐도 캐비넷이 끌린 자국이지. 분명히 여기에 뭔가 있다고!',
    fixes: Object.freeze([
      Object.freeze(['캐비넷', '캐비닛']),
      // Approved ROP1-B358 (S09-V06): the APK serves '아무리봐도'; the port serves '아무리 봐도'.
      Object.freeze(['아무리봐도', '아무리 봐도']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 78,
    source: '캐비넷 안에는 아무것도 없고, 바닥에는 끌린 자국이 있다라..',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 79,
    source: '..그렇다면 이 캐비넷을 끌어내 살펴보기로 하죠.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 82,
    source: '}모두 달려들어 캐비넷을 앞으로 움직였다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 85,
    source: '}선반 위에 무언가 있을까 싶어 캐비넷을 타고 올라가 보았다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 91,
    source: '}끌어낸 캐비넷과 벽 사이의 틈새를 들여다보았다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 92,
    source: '}벽과 캐비넷의 좁은 틈새에 열쇠가 떨어져 있다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 95,
    source: '}모두가 달려들어 캐비넷을 더 끌어내보려 했지만 쉽지 않았다.&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B322',
    mapId: 5,
    textId: 97,
    source: '}캐비넷을 끌어내지 않고 열쇠만 건져올릴 방법은 없을까?;만약 긴 장대같은 게 있다면...&',
    fixes: Object.freeze([Object.freeze(['캐비넷', '캐비닛']),
      Object.freeze(['장대같은', '장대 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 102,
    source: '..주환씨에게도 이런 게 있었지. 메세지인가..?',
    fixes: Object.freeze([Object.freeze(['메세지', '메시지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 5,
    textId: 105,
    source: '}말할 것도 없이, 두 사람에게 나온 메세지를 합치면 [죽음]이 된다...',
    fixes: Object.freeze([Object.freeze(['메세지', '메시지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 12,
    textId: 42,
    source: '}..지애씨가 온 이유는 이것이라는 범인의 메세지인가..&',
    fixes: Object.freeze([Object.freeze(['메세지', '메시지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 19,
    textId: 26,
    source: '만약 이 거울에 숨겨진 메세지가 있다면 힌트를 얻을 수 있을지 몰라!',
    fixes: Object.freeze([Object.freeze(['메세지', '메시지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 110,
    textId: 23,
    source: '}옆에 놓인 휴대폰을 들어 문자 메세지를 확인했다.&',
    fixes: Object.freeze([Object.freeze(['메세지', '메시지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 20,
    textId: 0,
    source: '}블럭을 다 맞추어 모양이 만들어졌지만 아무런 일도 일어나지 않았다.&',
    fixes: Object.freeze([Object.freeze(['블럭', '블록'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B321',
    mapId: 20,
    textId: 12,
    source: '}떼어내보니 한 쪽에 짧은 기둥이 달린 작은 블럭이었다.&',
    fixes: Object.freeze([Object.freeze(['블럭', '블록']),
      Object.freeze(['한 쪽', '한쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 30,
    textId: 2,
    source: '}건전지를 넣은 리모콘을 센서에 사용했다.&',
    fixes: Object.freeze([Object.freeze(['리모콘', '리모컨'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 31,
    textId: 35,
    source: '..이제 다시 리모콘을 사용해 보면..!',
    fixes: Object.freeze([Object.freeze(['리모콘', '리모컨'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 31,
    textId: 73,
    source: '}센서에 리모콘을 사용해 보았다.&',
    fixes: Object.freeze([Object.freeze(['리모콘', '리모컨'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 31,
    textId: 90,
    source: '}이번 방의 문도 리모콘으로 작동시키는 방식일까?&',
    fixes: Object.freeze([Object.freeze(['리모콘', '리모컨'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 31,
    textId: 91,
    source: '}..리모콘을 사용해 보았지만 아무 일도 일어나지 않았다.&',
    fixes: Object.freeze([Object.freeze(['리모콘', '리모컨'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 12,
    textId: 22,
    source: '}지애씨의 몸에서 알콜 냄새가 진동하고 있다.&',
    fixes: Object.freeze([Object.freeze(['알콜', '알코올'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 12,
    textId: 25,
    source: '이 냄새는.. 알콜 냄새인가요?',
    fixes: Object.freeze([Object.freeze(['알콜', '알코올'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B322',
    mapId: 104,
    textId: 46,
    source: '}주변에서 진동하는 냄새는...마치 알콜 냄새같다.',
    fixes: Object.freeze([Object.freeze(['알콜', '알코올']),
      Object.freeze(['냄새같다', '냄새 같다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B319',
    mapId: 118,
    textId: 32,
    source: '뜨헉!? 그런데 이사님이 왜 에어콘에 누워있는거예요?!',
    fixes: Object.freeze([Object.freeze(['에어콘', '에어컨']),
      // Approved ROP1-B319 (S20-05): the same string also splits '있는거예요'.
      Object.freeze(['있는거예요', '있는 거예요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B322',
    mapId: 51,
    textId: 11,
    source: '}이건..2층에서 모두를 떡실신시켰던 그 재수없는 커서 플래쉬 이펙트잖아!?',
    fixes: Object.freeze([Object.freeze(['플래쉬', '플래시']),
      Object.freeze(['재수없는', '재수 없는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 51,
    textId: 129,
    source: '}[스튜어x스 컨셉 캔슬, 끄아아아앙아아아]&',
    fixes: Object.freeze([Object.freeze(['컨셉', '콘셉트'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B319',
    mapId: 50,
    textId: 35,
    source: '{외모부터 시작해서 어느정도 오마쥬 해 보려 했지만..&',
    fixes: Object.freeze([Object.freeze(['오마쥬', '오마주']),
      Object.freeze(['어느정도', '어느 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B319',
    mapId: 50,
    textId: 11,
    source: '{하하하, 제작자인 저에게 그정도는 계란후라이 안 터뜨리고 뒤집는 만큼이나 쉬운 일이죠.&',
    fixes: Object.freeze([Object.freeze(['계란후라이', '달걀프라이']),
      Object.freeze(['그정도', '그 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 4,
    textId: 19,
    source: '...그야말로 전형적인 싸이코의 수작이지.',
    fixes: Object.freeze([Object.freeze(['싸이코', '사이코'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 22,
    textId: 48,
    source: '}세 자리 숫자를 입력하는 방식의 디지털 도어락이다.&',
    fixes: Object.freeze([Object.freeze(['도어락', '도어록'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 25,
    textId: 37,
    source: '}승아의 놀란 목소리에 고개를 들어 보니, 유리장 뒤에 도어락 장치가 있었다..!&',
    fixes: Object.freeze([Object.freeze(['도어락', '도어록'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 25,
    textId: 40,
    source: '}위층에서 본 것과 유사한 디지털 도어락이다.&',
    fixes: Object.freeze([Object.freeze(['도어락', '도어록'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 25,
    textId: 42,
    source: '}도어락 장치의 아래쪽에 [돌아가라]는 글자가 있다.&',
    fixes: Object.freeze([Object.freeze(['도어락', '도어록'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318',
    mapId: 25,
    textId: 31,
    source: '}유리장 뒤 벽에는 도어락 장치가 있었다.&',
    fixes: Object.freeze([Object.freeze(['도어락', '도어록'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B318 + ROP1-B320',
    mapId: 26,
    textId: 85,
    source: '}도어락 장치의 일부인 듯 하다. 꺼진 전원은 무엇을 눌러도 들어오지 않았다.&',
    fixes: Object.freeze([Object.freeze(['도어락', '도어록']),
      Object.freeze(['듯 하다', '듯하다'])]),
  }),
  // Approved ROP1-B319 (S20-05): the APK EventMgr_getString 0x35280 and
  // CSV_getText 0x4a7a4 serve dependent/unit-noun spacing verbatim
  // ('이럴수가', '할때', '다른것', '하는거야', '두번째', '이정도', '진행중인'
  //  ...); the port serves the standard spacing for those map/text ids and
  // catalog rows only (a box that would change lines or push punctuation
  // to a line start is left as shipped; keyword 42 keeps heading ==
  // subject).
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 12,
    textId: 68,
    source: '..어떻게 이럴수가, 아까는 분명히 없었잖아..!',
    fixes: Object.freeze([Object.freeze(['이럴수가', '이럴 수가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 50,
    textId: 44,
    source: '{이럴수가.. 난 뻥뻥 터질 줄 알고 준비한건데..&',
    fixes: Object.freeze([Object.freeze(['이럴수가', '이럴 수가']),
      Object.freeze(['한건데', '한 건데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 112,
    textId: 61,
    source: '...그럴수가! 몰랐었는데...',
    fixes: Object.freeze([Object.freeze(['그럴수가', '그럴 수가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 4,
    textId: 26,
    source: '..그건 댁들이 정말 갈때까지 간 놈들을 보지 못해서 하는 소리지.',
    fixes: Object.freeze([Object.freeze(['갈때까지', '갈 때까지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B407',
    mapId: 16,
    textId: 16,
    source: '사실 전 은영씨를 처음 봤을때부터, 혹시 정가건설의 둘째딸 정은영씨가 아닌가 궁금했었습니다.&',
    fixes: Object.freeze([Object.freeze(['을때부터', '을 때부터']),
      // Approved ROP1-B407 (S20-05): the APK serves '둘째딸' joined; the port serves '둘째 딸'.
      Object.freeze(['둘째딸', '둘째 딸'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 16,
    textId: 19,
    source: '}처음 보았을때 왠지 낯익다고 느꼈던 것은 매스컴에서 자주 보아서였나..',
    fixes: Object.freeze([Object.freeze(['을때', '을 때'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 24,
    textId: 7,
    source: '}내려가는 계단을 타고 아래층으로 내려왔다. 불을 켤 수 있을때까지 손전등이 버텨주어야 할텐데..&',
    fixes: Object.freeze([Object.freeze(['을때까지', '을 때까지']),
      Object.freeze(['할텐데', '할 텐데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 24,
    textId: 88,
    source: '}이럴때일수록 더욱 서로를 믿어야 한다.&',
    fixes: Object.freeze([Object.freeze(['럴때일수록', '럴 때일수록'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 72,
    source: '그렇군요. 그럼 다음에 선호씨가 모두 깨울때까지 쉬도록 하시죠.',
    fixes: Object.freeze([Object.freeze(['울때까지', '울 때까지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 104,
    textId: 24,
    source: '태현씨와 강민씨가 불침번을 서며 이야기할때 그만 조용히 해 달라고 한 건 나였구요.',
    fixes: Object.freeze([Object.freeze(['할때', '할 때'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 109,
    textId: 95,
    source: '}하지만 아까 돌아봤을때는 뒤에 아무도 없었는데...&',
    fixes: Object.freeze([Object.freeze(['을때는', '을 때는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 116,
    textId: 7,
    source: '그럼 불침번을 설때 발생한 사건은 어떻게 설명할거지?',
    fixes: Object.freeze([Object.freeze(['설때', '설 때']),
      Object.freeze(['할거지', '할 거지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 2,
    textId: 26,
    source: '}너나할것 없이 모두 땀투성이었다.&',
    fixes: Object.freeze([Object.freeze(['너나할것', '너나 할 것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 3,
    textId: 52,
    source: '..다른것부터 확인해 보자고!',
    fixes: Object.freeze([Object.freeze(['다른것', '다른 것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 3,
    textId: 98,
    source: '이런것만 보면 지우고 싶다니까. 제대한 지가 언젠데..',
    fixes: Object.freeze([Object.freeze(['이런것', '이런 것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B322 + ROP1-B366',
    mapId: 51,
    textId: 9,
    source: '}...쌍심지같은것까지 효과로 보여주지마...&',
    fixes: Object.freeze([
      Object.freeze(['같은것', '같은 것']),
      Object.freeze(['쌍심지같은', '쌍심지 같은']),
      // Approved ROP1-B366 (S20-05): the APK serves '보여주지마'; the port serves '보여주지 마'.
      Object.freeze(['보여주지마', '보여주지 마']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 116,
    textId: 118,
    source: '}그런것까지는 생각해보지 못했다. ..아래 깔린 건 누구지?&',
    fixes: Object.freeze([Object.freeze(['그런것', '그런 것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 90,
    source: '..이젠 더 이상 놀랄것도 없어..',
    fixes: Object.freeze([Object.freeze(['놀랄것', '놀랄 것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 50,
    textId: 58,
    source: '난 또 무슨 삼돌이나 띨박이 이런 이름이 나올줄 알았는데..',
    fixes: Object.freeze([Object.freeze(['나올줄', '나올 줄'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 1,
    textId: 10,
    source: '이건 열쇠도 없고, 어쩌지? ..전원 몸통박치기로 콜 하는거야?',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 1,
    textId: 46,
    source: '근데 말이다. 내는 이정도 무게에는 장갑이 찢어질거라는 생각이 든다.',
    fixes: Object.freeze([Object.freeze(['질거라', '질 거라']),
      Object.freeze(['이정도', '이 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 3,
    textId: 26,
    source: '다시 닫혀버린거야..?',
    fixes: Object.freeze([Object.freeze(['린거야', '린 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 3,
    textId: 36,
    source: '세면대 밑의 파이프를 고정한 볼트와 너트를 빼내면, 고인 물을 빼낼 수 있을거야!',
    fixes: Object.freeze([Object.freeze(['을거야', '을 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 4,
    textId: 2,
    source: '}심장이 격렬하게 뛰었다.;..대체 무슨 일이 벌어지고 있는거지...!&',
    fixes: Object.freeze([Object.freeze(['는거지', '는 거지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 4,
    textId: 5,
    source: '}주환씨의 시체가 사라졌다..어떻게 된거지?&',
    fixes: Object.freeze([Object.freeze(['된거지', '된 거지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 4,
    textId: 87,
    source: '전공이 이런거다 보니, 게다가 이건 가장 간단한 레버형 스위치의 구조지.',
    fixes: Object.freeze([Object.freeze(['런거다', '런 거다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 7,
    textId: 0,
    source: '얼마나 자는거야? 누가 보면 죽은 줄 알겠어.',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 7,
    textId: 28,
    source: '괜찮은거예요?',
    fixes: Object.freeze([Object.freeze(['은거예요', '은 거예요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 7,
    textId: 46,
    source: '자, 그럼 들어올릴테니 그대로 잡고 옆으로 옮기는거예요!',
    fixes: Object.freeze([Object.freeze(['는거예요', '는 거예요']),
      Object.freeze(['들어올릴테니', '들어올릴 테니'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B322',
    mapId: 9,
    textId: 50,
    source: '..맞아. 오고 가면서 열쇠같은 걸 꽂아 놓는거지.',
    fixes: Object.freeze([Object.freeze(['는거지', '는 거지']),
      Object.freeze(['열쇠같은', '열쇠 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 13,
    textId: 16,
    source: '뭐? 소원수리? 이딴 게 여기 왜 있는거야?',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 13,
    textId: 27,
    source: '이젠 내 차례인거야? 내 차례냐고!!!',
    fixes: Object.freeze([Object.freeze(['인거야', '인 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 16,
    textId: 10,
    source: '무슨 말이 하고 싶은거죠?',
    fixes: Object.freeze([Object.freeze(['은거죠', '은 거죠'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 16,
    textId: 13,
    source: '}하지만 무열씨는 무슨 이야기를 하고 있는거지?',
    fixes: Object.freeze([Object.freeze(['는거지', '는 거지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 16,
    textId: 45,
    source: '..말로는 무엇이든 꾸며낼 수 있죠. 사실 당신이 가장 질나쁜 인간일 수도 있는거니까요.',
    fixes: Object.freeze([Object.freeze(['는거니', '는 거니'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 18,
    textId: 4,
    source: '얼굴은 보이지 않았지만, 손가락에 붙인 밴드로 본인일거라고 추측하고 넘어갔을 뿐이야.',
    fixes: Object.freeze([Object.freeze(['일거라', '일 거라'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 19,
    textId: 33,
    source: '팔을 어느정도 안까지 넣은 다음에 연장선을 던져넣으면, 열쇠를 건져낼 수 있을거야!',
    fixes: Object.freeze([Object.freeze(['을거야', '을 거야']),
      Object.freeze(['어느정도', '어느 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 20,
    textId: 1,
    source: '젠장!! 사람 놀리는거야!!',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 21,
    textId: 30,
    source: '기절한건가?',
    fixes: Object.freeze([Object.freeze(['한건가', '한 건가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 21,
    textId: 50,
    source: '다른 식으로 꺼낼 수 있는 방법이 있을거예요..',
    fixes: Object.freeze([Object.freeze(['을거예요', '을 거예요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 22,
    textId: 7,
    source: '..여기까지 와서 죽을 성 싶어? 꼭 살아 남을거라고..!',
    fixes: Object.freeze([Object.freeze(['을거라', '을 거라'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 22,
    textId: 17,
    source: '..나쁠거야 없지. 아직 불안은 사라진 게 아니야.',
    fixes: Object.freeze([Object.freeze(['쁠거야', '쁠 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 22,
    textId: 26,
    source: '한 개씩은 가지고 다니는 게 안전할거라고.',
    fixes: Object.freeze([Object.freeze(['할거라', '할 거라'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 26,
    textId: 59,
    source: '열고 들어온거지. 주인이.',
    fixes: Object.freeze([Object.freeze(['온거지', '온 거지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 30,
    textId: 4,
    source: '..정말 이런걸로 열리는건가?',
    fixes: Object.freeze([Object.freeze(['는건가', '는 건가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 32,
    textId: 23,
    source: '뭐야, 무슨 일이 벌어지는거야!',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 33,
    textId: 46,
    source: '그래서 내가 준비한거야. 너희에게 어울리는 최후를.',
    fixes: Object.freeze([Object.freeze(['한거야', '한 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 50,
    textId: 128,
    source: '나라도 스스로 못생겼다고 인정하기는 힘들거야.',
    fixes: Object.freeze([Object.freeze(['들거야', '들 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B364',
    mapId: 51,
    textId: 55,
    source: '원하는게 이런건가!!?',
    fixes: Object.freeze([
      Object.freeze(['런건가', '런 건가']),
      // Approved ROP1-B364 (S20-03): the APK serves '원하는게'; the port serves '원하는 게'.
      Object.freeze(['원하는게', '원하는 게']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 61,
    source: '설마 지금 내게 명령을 내린거야?',
    fixes: Object.freeze([Object.freeze(['린거야', '린 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 68,
    source: '그런 짓을 하다간.. 5번키가 닳아 없어지고 말거예요!!',
    fixes: Object.freeze([Object.freeze(['말거예요', '말 거예요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 102,
    source: '나도! 의사라고 빈약할거라는 고정관념을 버려!',
    fixes: Object.freeze([Object.freeze(['할거라', '할 거라'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 101,
    textId: 43,
    source: '그렇지. 만약에 내가 이 덩치를 손보려고 작정했다면 더 빠르고 확실한 수를 썼을거야.',
    fixes: Object.freeze([Object.freeze(['을거야', '을 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 18,
    source: '..우리 중에 범인이 있을거라는 말?',
    fixes: Object.freeze([Object.freeze(['을거라', '을 거라'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 107,
    textId: 5,
    source: '뭔 소릴 하는거야?',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 112,
    textId: 4,
    source: '}..대체 뭐가 어떻게 돌아가는거야??&',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 114,
    textId: 26,
    source: '...무,뭐가 어떻게 되는거야!',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 116,
    textId: 78,
    source: '만약 죽이려고 마음을 먹었다면 더 쉽고 빠르게 치명상을 입힐 수 있는 무기를 사용했을거야.',
    fixes: Object.freeze([Object.freeze(['을거야', '을 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 116,
    textId: 163,
    source: '그래서 생각한거야, 무언가 거짓말을 하고 있다, 누군가가 듣고서 알려준 건 아닐까..하고.',
    fixes: Object.freeze([Object.freeze(['한거야', '한 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 117,
    textId: 109,
    source: '말 그대로 악인의 최후지. 된통 걸린거야.',
    fixes: Object.freeze([Object.freeze(['린거야', '린 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 10,
    source: '그건 그렇다 치고 왜 저런 장소에 누워있는거야!',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 34,
    source: '눕고 싶으면 눕는거지, 뭔 말이 많아!',
    fixes: Object.freeze([Object.freeze(['는거지', '는 거지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 41,
    source: '..대체 왜 여기다 쓸데없이 공을 들인거야..',
    fixes: Object.freeze([Object.freeze(['인거야', '인 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 47,
    source: '뭐야! 어디서 이야기하는거야!',
    fixes: Object.freeze([Object.freeze(['는거야', '는 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 49,
    source: '..무열씨? 왜 혼자 말하고 혼자 대답하시는거예요?',
    fixes: Object.freeze([Object.freeze(['는거예요', '는 거예요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B351',
    mapId: 118,
    textId: 51,
    source: '아니, 왜 갑자기 [영웅x기]같은 꺽쇠 스타일로 말씀하시는거예요?!',
    fixes: Object.freeze([
      Object.freeze(['는거예요', '는 거예요']),
      // Approved ROP1-B351 (S09-03): the APK serves '꺽쇠'; the port serves '꺾쇠'.
      Object.freeze(['꺽쇠', '꺾쇠']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 112,
    textId: 66,
    source: '그랬다가 선호씨가 다음 희생양이 된다면 누가 책임지는거죠?',
    fixes: Object.freeze([Object.freeze(['는거죠', '는 거죠'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B332',
    mapId: 0,
    textId: 36,
    source: '{[SYSTEM : 인물 파일]&;;등장인물의 프로필이 등록 및 갱신된다. b단축아이콘으로 메뉴를 연 뒤 두번째 [인물 파일] 항목으로 들어가서 확인할 수 있다.;단축 아이콘 f;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    fixes: Object.freeze([
      Object.freeze(['두번째', '두 번째']),
      // Approved ROP1-B332 (S19-V02): the APK serves '단축 아이콘' spaced
      // while keyword pages write '단축아이콘'; the port serves the solid spelling.
      Object.freeze(['단축 아이콘', '단축아이콘']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 5,
    textId: 46,
    source: '..그녀가 회사에서 첫번째 자살을 시도한 것은 지난 가을이었습니다.',
    fixes: Object.freeze([Object.freeze(['첫번째', '첫 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 9,
    textId: 0,
    source: '}홀에서 얻은 쇠기둥 중에 두번째로 길고 가는 것을 꺼냈다.&',
    fixes: Object.freeze([Object.freeze(['두번째', '두 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 12,
    textId: 55,
    source: '선호씨, 뭘 알고 있습니까. 아까 말했던 다섯번째 침상이라는 건 무슨 이야기죠?',
    fixes: Object.freeze([Object.freeze(['다섯번째', '다섯 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 12,
    textId: 61,
    source: '그 자식 자리가 다섯번째 침상이었어.',
    fixes: Object.freeze([Object.freeze(['다섯번째', '다섯 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 138,
    source: '}[첫번째 방으로부터 1-2-2-4-4-4-2-3-2]&',
    fixes: Object.freeze([Object.freeze(['첫번째', '첫 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 100,
    textId: 5,
    source: '..그녀가 회사에서 첫번째 자살을 시도한 것은 지난 가을이었습니다.',
    fixes: Object.freeze([Object.freeze(['첫번째', '첫 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 45,
    source: '}은영씨는 자기 할 말이 끝나자 바로 왼쪽 두번째 방으로 들어가 버렸다.&',
    fixes: Object.freeze([Object.freeze(['두번째', '두 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 48,
    source: '}강민씨는 오른쪽 두번째, 승아는 가운데 방을 쓰고 무열씨는 내 방에 함께 자게 되었다.&',
    fixes: Object.freeze([Object.freeze(['두번째', '두 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 74,
    source: '}강민씨와 교대하고 오른쪽 두번째 방으로 들어갔다.&',
    fixes: Object.freeze([Object.freeze(['두번째', '두 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 76,
    source: '}강민씨는 오른쪽 두번째, 승아는 가운데 방을 쓰게 되었다.&',
    fixes: Object.freeze([Object.freeze(['두번째', '두 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 109,
    textId: 32,
    source: '}당신은 첫번째 도전에서 실패했습니다.&',
    fixes: Object.freeze([Object.freeze(['첫번째', '첫 번째'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B369',
    mapId: 117,
    textId: 98,
    source: '처음에 발견했던 주환의 시체 기억나나? 그게 바로 제 3의 인물. 두번째 공범이지.',
    fixes: Object.freeze([
      Object.freeze(['두번째', '두 번째']),
      // Approved ROP1-B369 (S20-V02): the APK serves '제 3의 인물'; the port serves '제3의 인물'.
      Object.freeze(['제 3의 인물', '제3의 인물']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 3,
    textId: 15,
    source: '이정도는 제끼고 갈 수 있다 아이가?',
    fixes: Object.freeze([Object.freeze(['이정도', '이 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 4,
    textId: 70,
    source: '..이정도면 가능하겠어.',
    fixes: Object.freeze([Object.freeze(['이정도', '이 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 7,
    textId: 48,
    source: '}두꺼운 유리판이 조금씩 위로 올라갔다. 어느정도 올라가자 사람들이 힘을 모아 유리판을 옆으로 밀어냈다.&',
    fixes: Object.freeze([Object.freeze(['어느정도', '어느 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 16,
    textId: 54,
    source: '..네, 이정도는 문제없습니다.',
    fixes: Object.freeze([Object.freeze(['이정도', '이 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B351',
    mapId: 18,
    textId: 20,
    source: '}긁힌 자국은 천정에서부터 무릎 아래정도까지 심하게 나 있고, 그 아래로는 깨끗했다.&',
    fixes: Object.freeze([
      Object.freeze(['아래정도', '아래 정도']),
      // Approved ROP1-B351 (S09-03): the APK serves '천정'; the port serves '천장'.
      Object.freeze(['천정', '천장']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 19,
    textId: 40,
    source: '팔이 어느정도 들어가야 꺼낼 수 있을 것 같아!',
    fixes: Object.freeze([Object.freeze(['어느정도', '어느 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 28,
    textId: 23,
    source: '}낡은 관리대장이다. 안은 절반정도 찢겨진 채였다.&',
    fixes: Object.freeze([Object.freeze(['절반정도', '절반 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 50,
    textId: 43,
    source: '무서울정도로 재미없다..!',
    fixes: Object.freeze([Object.freeze(['무서울정도', '무서울 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 50,
    textId: 45,
    source: '}이정도로 붐업을 기대했다니, 정말 친구 하나 없을 것 같은 자식이다.&',
    fixes: Object.freeze([Object.freeze(['이정도', '이 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 103,
    textId: 11,
    source: '글쎄요.. 전 어느정도는 찬성하는 입장입니다.',
    fixes: Object.freeze([Object.freeze(['어느정도', '어느 정도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 1,
    textId: 36,
    source: '난 다리를 다쳐서 마음속으로 응원만 할테니 이해들 하시게.',
    fixes: Object.freeze([Object.freeze(['할테니', '할 테니'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 38,
    source: '..어째서. 여럿이 있는 게 안전할텐데요.',
    fixes: Object.freeze([Object.freeze(['할텐데', '할 텐데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 103,
    textId: 33,
    source: '처음 이곳에 도착했을 때 받았던 불길한 느낌을 믿고 돌아갔다면 이런 상황에 빠지진 않았을텐데...',
    fixes: Object.freeze([Object.freeze(['않았을텐데', '않았을 텐데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 104,
    textId: 53,
    source: '불침번 모두 홀에서 지키고 있었다면 무엇이 나타나도 보았을텐데..',
    fixes: Object.freeze([Object.freeze(['보았을텐데', '보았을 텐데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 16,
    textId: 35,
    source: '}어딘가 열쇠가 있을텐데...&',
    fixes: Object.freeze([Object.freeze(['있을텐데', '있을 텐데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B321',
    mapId: 24,
    textId: 11,
    source: '본인이나 걱정하시죠.. 난 어떻게든 이 곳에서 나가고 말테니.',
    fixes: Object.freeze([Object.freeze(['말테니', '말 테니']),
      Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 66,
    source: '팀원들 모두 따로 얼굴이 없기 때문에 은근슬쩍 남의 얼굴을 빌려서 이야기할테니, 이해해 주시길 바라구요.',
    fixes: Object.freeze([Object.freeze(['할테니', '할 테니'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 18,
    textId: 2,
    source: '...실제로는 얼마 이하로는 내려가지 않게 되어 있었던 걸테지.',
    fixes: Object.freeze([Object.freeze(['걸테지', '걸 테지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 7,
    source: '}어쩔 수 없다. 주인공다운 환상의 조사실력을 보여주는 수 밖에..&',
    fixes: Object.freeze([Object.freeze(['수 밖에', '수밖에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 101,
    textId: 14,
    source: '}다희씨의 상태가 많이 좋지 않았지만 결국 그녀도 일어설 수 밖에 없었다.&',
    fixes: Object.freeze([Object.freeze(['수 밖에', '수밖에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 116,
    textId: 105,
    source: '그렇다면 이제 모든 걸 끝내는 수 밖에 없겠군.',
    fixes: Object.freeze([Object.freeze(['수 밖에', '수밖에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 61,
    source: '이름에도 데이터가 없어서 할 수 없이 무열이 이름을 쓸 수 밖에 없더군요.',
    fixes: Object.freeze([Object.freeze(['수 밖에', '수밖에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B397',
    mapId: 1,
    textId: 5,
    source: '{[SYSTEM : 미니맵 확인]&;;단축아이콘 a을 누르면 진행중인 층의 미니맵을 확인할 수 있다.;단, 한번이라도 들어가 본 방만 표시되며 가 보지 못한 곳은 표시되지 않는다.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    fixes: Object.freeze([
      Object.freeze(['진행중인', '진행 중인']),
      // Approved ROP1-B397 (S09-05): the APK serves '한번이라도' verbatim; the port serves '한 번이라도'.
      Object.freeze(['한번이라도', '한 번이라도']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 9,
    textId: 55,
    source: '}범인이 우리 안에..? 아직은 심증 뿐, 정확히 단정지어 말할 순 없다.&',
    fixes: Object.freeze([Object.freeze(['심증 뿐,', '심증뿐,'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 18,
    textId: 6,
    source: '즉, 우리들 중 죽음을 가장할 수 있는 사람은 허강민 뿐이라는 이야기지.',
    fixes: Object.freeze([Object.freeze(['허강민 뿐', '허강민뿐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319 + ROP1-B363',
    mapId: 20,
    textId: 42,
    source: '..이건 말도 안돼... 이제 우리 셋 뿐이라는 거야?..',
    fixes: Object.freeze([
      Object.freeze(['셋 뿐', '셋뿐']),
      // Approved ROP1-B363 (S20-02): the APK serves '안돼'; the port serves '안 돼'.
      Object.freeze(['안돼', '안 돼']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 112,
    textId: 47,
    source: '..전 반대합니다. 의심스럽다고 해도 심증 뿐이지 않습니까?',
    fixes: Object.freeze([Object.freeze(['심증 뿐', '심증뿐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 107,
    source: '너희 이미지는 모두 기획자가 시킨 대로 그린거라고!',
    fixes: Object.freeze([Object.freeze(['린거라', '린 거라'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 111,
    source: '아니, 뭐가 어떻게 된거야?!',
    fixes: Object.freeze([Object.freeze(['된거야', '된 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 118,
    source: '사실 너도 이미지가 있었는데, 기획자가 주인공 얼굴은 빼자고 해서 빠진거야..',
    fixes: Object.freeze([Object.freeze(['진거야', '진 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 123,
    source: '만세! 난 이제 내 모습 그대로를 사랑할거야!!',
    fixes: Object.freeze([Object.freeze(['할거야', '할 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 184,
    source: '그거 비싼거야! 어디 함부로 터치를 하려고 들어?!',
    fixes: Object.freeze([Object.freeze(['싼거야', '싼 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 51,
    textId: 206,
    source: '..대체 뭐가 지나간거야.........',
    fixes: Object.freeze([Object.freeze(['간거야', '간 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 102,
    textId: 49,
    source: '..아니.;아닐거야.',
    fixes: Object.freeze([Object.freeze(['닐거야', '닐 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 104,
    textId: 58,
    source: '}의심스러운 점이 있는 건 사실이지만, 이런 증거만으로 선호씨를 범인이나 공범으로 몰 수 있는걸까?&',
    fixes: Object.freeze([Object.freeze(['는걸까', '는 걸까'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 108,
    textId: 34,
    source: '손전등..전등은 어디로 간거야!',
    fixes: Object.freeze([Object.freeze(['간거야', '간 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 109,
    textId: 59,
    source: '}..지금 승아가 나를 찌른건가, 내가 준 무기로..?&',
    fixes: Object.freeze([Object.freeze(['른건가', '른 건가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 109,
    textId: 60,
    source: '..어..떻게 된거야?..',
    fixes: Object.freeze([Object.freeze(['된거야', '된 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 109,
    textId: 89,
    source: '}선호씨가.. 나를 찌른건가?..&',
    fixes: Object.freeze([Object.freeze(['른건가', '른 건가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 109,
    textId: 93,
    source: '도대체 왜 그런거야! 왜!!',
    fixes: Object.freeze([Object.freeze(['런거야', '런 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 110,
    textId: 34,
    source: '..그래. 모든 게 잘 될거야..',
    fixes: Object.freeze([Object.freeze(['될거야', '될 거야'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 114,
    textId: 34,
    source: '}어디서부터 잘못된걸까...&',
    fixes: Object.freeze([Object.freeze(['된걸까', '된 걸까'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 116,
    textId: 137,
    source: '그렇다면 정은영의 말을 듣고 조용해 진 건 어떻게 설명할거지?',
    fixes: Object.freeze([Object.freeze(['할거지', '할 거지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 2,
    source: '}그게 중요한 게 아닌거같은데..&',
    fixes: Object.freeze([Object.freeze(['닌거같', '닌 거 같'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 118,
    textId: 69,
    source: '}인사할거면 정중하게 인사만 해?!&',
    fixes: Object.freeze([Object.freeze(['할거면', '할 거면'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 22,
    textId: 24,
    source: '모든 게 끝났다고는 하지만.. 언제 필요해질 지 모르지.',
    fixes: Object.freeze([Object.freeze(['필요해질 지 모', '필요해질지 모'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 33,
    textId: 60,
    source: '하지만 범인의 이름을 입에 올리는 순간 지켜보던 네놈이 우리를 한번에 처리하려고 시도할 지 모른다고 생각했다.&',
    fixes: Object.freeze([Object.freeze(['시도할 지 모', '시도할지 모'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 7,
    textId: 16,
    source: '}다섯개의 부서진 문이 늘어선 옆으로 철문이 있다.&',
    fixes: Object.freeze([Object.freeze(['다섯개의', '다섯 개의'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 117,
    textId: 51,
    source: '흥신소의 김주환과 남은 한명은 모르겠군.',
    fixes: Object.freeze([Object.freeze(['한명은', '한 명은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 0,
    textId: 10,
    source: '어이, 생각해보니 우리 일행중에 흥신소 아저씨가 있잖아? 그 사람에게 맡기자고.',
    fixes: Object.freeze([Object.freeze(['일행중에', '일행 중에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 24,
    textId: 26,
    source: '범인은 셋중에',
    fixes: Object.freeze([Object.freeze(['셋중에', '셋 중에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B319',
    mapId: 50,
    textId: 31,
    source: '{하긴, 선택지가 두 개 뿐이니 이거 아니면 저걸 택할 수 밖엔 없었겠지요. 하하하.&',
    fixes: Object.freeze([Object.freeze(['두 개 뿐', '두 개뿐']),
      Object.freeze(['수 밖', '수밖'])]),
  }),
  // Approved ROP1-B320 (S20-06): the APK EventMgr_getString 0x35280 and
  // CSV_getText 0x4a7a4 serve '듯 하다' split forms ('듯 하다', '듯 한',
  // '듯 해', '듯 했', '듯 합니다', ...) verbatim; the port serves the
  // joined '듯하다' forms for those map/text ids and keyword rows only
  // (a space removal never adds a line; the box keeps its lines except
  // that map 14 #27 / 17 #47 lose a shipped lone punctuation line, which
  // is the improvement; map 103 #24 is left as shipped because the join
  // would put a lone '.' on a line).
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 0,
    textId: 88,
    source: '}..상자 안이 궁금하긴 하지만, 일단 문부터 조사해 보는 게 순서일 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 3,
    textId: 44,
    source: '}-그러나 주환씨는 그렇게 생각하지 않는 듯 하다.',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 3,
    textId: 66,
    source: '}세면대에 고인 더러운 물은 강한 산인 듯 하다. 빼낼 수 있는 방법이 없을까?&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 4,
    textId: 80,
    source: '레버를 올리면 문이 열리지만 손을 놓으면 즉시 원래대로 닫혀버리는 듯 하군..',
    fixes: Object.freeze([Object.freeze(['듯 하군', '듯하군'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 5,
    textId: 109,
    source: '}긴 안테나다.;이 카세트 플레이어는 라디오 겸용인 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 7,
    textId: 2,
    source: '밤새 나아진 것도 나빠진 것도 없는 듯 하군.',
    fixes: Object.freeze([Object.freeze(['듯 하군', '듯하군'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 7,
    textId: 11,
    source: '}침대방에 쇠기둥을 꽂은 게 이 서랍을 작동시킨 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 10,
    textId: 45,
    source: '}방과 방 사이는 서너 명의 사람들이 부르는 소리를 듣지 못할 정도의 철저한 방음이 되는 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 14,
    textId: 2,
    source: '}먼지 쌓인 기계장치는 전원이 꺼진 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 14,
    textId: 4,
    source: '이 돌조각을 구멍 아래로 떨어뜨려 보죠. 그럼 대강 높이나 바닥의 상태를 알 수 있을 듯 합니다.',
    fixes: Object.freeze([Object.freeze(['듯 합니다', '듯합니다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 16,
    textId: 38,
    source: '..안쪽에서는 잠금쇠를 풀 수 있는 듯 하군.',
    fixes: Object.freeze([Object.freeze(['듯 하군', '듯하군'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 16,
    textId: 44,
    source: '..이건 제가 여기 오게 된 사건에 대한 이야기인 듯 합니다. ..게다가 오해이기도 하구요.',
    fixes: Object.freeze([Object.freeze(['듯 합니다', '듯합니다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 16,
    textId: 56,
    source: '}얇은 자처럼 보인다. 약해 보이지만 결을 어떻게 쓰냐에 따라서는 칼에 가깝게 사용할 수 있을 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 17,
    textId: 67,
    source: '가스다. 아무래도 가스를 튼 듯 해..!',
    fixes: Object.freeze([Object.freeze(['듯 해', '듯해'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 17,
    textId: 75,
    source: '}무언가 붙였다 떼어낸 듯 한 자국이 남아 있다.&',
    fixes: Object.freeze([Object.freeze(['듯 한', '듯한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 22,
    textId: 20,
    source: '}지금까지 들어본 적 없는 다정한 말투다. 나만큼이나 승아도 놀란 듯 했다.&',
    fixes: Object.freeze([Object.freeze(['듯 했다', '듯했다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 22,
    textId: 58,
    source: '일부러 만든 형태인 듯 한데, 어딘가 쓸모가 있겠지.',
    fixes: Object.freeze([Object.freeze(['듯 한데', '듯한데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 22,
    textId: 68,
    source: '}억지로 글자를 지운 듯 한 느낌을 주는 표지판이다.&',
    fixes: Object.freeze([Object.freeze(['듯 한', '듯한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 24,
    textId: 37,
    source: '}반대쪽에서 몇 번 문을 당기는 듯 하더니, 선호씨의 목소리가 들려왔다.&',
    fixes: Object.freeze([Object.freeze(['듯 하더니', '듯하더니'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 24,
    textId: 40,
    source: '}..역시 묘하게 들뜬 듯 한 목소리. 무엇이 즐거운 거지?&',
    fixes: Object.freeze([Object.freeze(['듯 한', '듯한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 25,
    textId: 3,
    source: '}범인은 우리가 샤워실에 있는 동안 이 문을 통해 돌아나간 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320 + ROP1-B391',
    mapId: 26,
    textId: 80,
    source: '}화분 안의 작은 나무는 오래 전에 말라 죽은 듯 했다.&',
    fixes: Object.freeze([
      // Approved ROP1-B391 (S12-V01): the APK EventMgr_getString 0x35280 serves
      // '오래 전에' split; the port serves the solid standard '오래전에'.
      Object.freeze(['오래 전에', '오래전에']),
      Object.freeze(['듯 했다', '듯했다']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 28,
    textId: 12,
    source: '}안에 무언가 들어있는 듯 하지만 잠겨 있어 열어볼 수 없다.&',
    fixes: Object.freeze([Object.freeze(['듯 하지만', '듯하지만'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320 + ROP1-B351',
    mapId: 29,
    textId: 34,
    source: '}천정에 둥근 구멍이 뚫려 있다. 환기구로 통하는 듯 하다.&',
    fixes: Object.freeze([
      Object.freeze(['듯 하다', '듯하다']),
      // Approved ROP1-B351 (S09-03): the APK serves '천정'; the port serves '천장'.
      Object.freeze(['천정', '천장']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 50,
    textId: 101,
    source: '}..아무래도 농담이 아닌 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 51,
    textId: 71,
    source: '}다행히도 납득한 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 51,
    textId: 135,
    source: '저쪽 음료는 하루가 지난 듯 하군.',
    fixes: Object.freeze([Object.freeze(['듯 하군', '듯하군'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 100,
    textId: 7,
    source: '}방 안에 뉴스 캐스터의 목소리가 울려퍼졌다. 늘어난 듯 한 낮은 억양, 노이즈가 잔뜩 낀 음질이 음산한 느낌이다.&',
    fixes: Object.freeze([Object.freeze(['듯 한', '듯한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 102,
    textId: 5,
    source: '}침대방의 문이 반쯤 떨어져 방 안에서 부르는 소리가 들리는 듯 하다.&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 108,
    textId: 43,
    source: '}누군가 아득하게 먼 곳에서 부르는 듯 한 소리다.&',
    fixes: Object.freeze([Object.freeze(['듯 한', '듯한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 118,
    textId: 7,
    source: '}하지만 모두 승아의 비명에 더 놀란 듯 했다..&',
    fixes: Object.freeze([Object.freeze(['듯 했다', '듯했다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 14,
    textId: 27,
    source: '}벽에서 떨어져 나온 듯 한 작은 조각이다.&',
    fixes: Object.freeze([Object.freeze(['듯 한', '듯한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B320',
    mapId: 17,
    textId: 47,
    source: '}가스가 나오면서 문이 잠겨진 듯 하다..!&',
    fixes: Object.freeze([Object.freeze(['듯 하다', '듯하다'])]),
  }),

  // Approved ROP1-B321 (S20-07): the APK EventMgr_getString 0x35280 and
  // CSV_getText 0x4a7a4 serve split single words ('이 곳', '아무 것',
  // '그 날', '그 쪽', '한 쪽', '그 중', '군데 군데', '눈 앞', ...) and
  // '-어하다' verbs verbatim; the port serves the joined standard forms
  // for those map/text ids and keyword rows only (keyword descriptions
  // 0 / 39 / 47 included; keyword 0 loses a shipped lone '.' line,
  // which is the improvement).
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 24,
    textId: 28,
    source: '좋아.. 어떻게든 이 곳에서 나가주겠어.',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 26,
    textId: 54,
    source: '이 곳에서;살아 나가야 한다.',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 47,
    textId: 4,
    source: '..이 곳을 만든 사람이 변태가 아닌가 싶어요.',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 101,
    textId: 6,
    source: '}그건 우리들을 이 곳에 불러모아 고통스러운 죽음으로 인도하겠노라는 악마의 선언이었다..!&',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 101,
    textId: 32,
    source: '}어떻게든, 무슨 수를 써서든 이 곳에서 살아 나간다.;그래야만 한다..!&',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 101,
    textId: 38,
    source: '우리는, 모두 살아서 이 곳을 나가야 합니다. 그럴 수 있을 거예요.;힘을 냅시다!',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 102,
    textId: 52,
    source: '}마지막 가치를 믿고, 이 곳을 나갈 수 있도록 힘을 모아야 한다.&',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 102,
    textId: 95,
    source: '}승아의 마음이 느껴진다.;그래, 반드시 승아와 함께 살아서 이 곳을 빠져 나가자.&',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 103,
    textId: 18,
    source: '강민씨는, 어떤 일로 이 곳에 불려왔죠?',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 103,
    textId: 35,
    source: '}우리는 그것을 밝히려 이 곳에 들어왔다.;...그리고 벌써 두 사람이 목숨을 잃었다.&',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 33,
    source: '}이제 새로운 등장인물과 선택지를 이용해 이 곳에서 빠져나가는 게 가능해집니다.&',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 113,
    textId: 8,
    source: '이쯤해서 자네들이 이 곳에 온 이유도 알고 싶은데, 괜찮겠지?',
    fixes: Object.freeze([Object.freeze(['이 곳', '이곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 3,
    textId: 56,
    source: '}더러운 물이 고여 있다. 어렴풋이 안이 들여다 보이지만 아무 것도 없다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 8,
    textId: 21,
    source: '}아무 것도 없다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 9,
    textId: 12,
    source: '}아무 것도 없다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 10,
    textId: 42,
    source: '}아무 것도 없다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 11,
    textId: 12,
    source: '}아무 것도 없다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 12,
    textId: 21,
    source: '}아무 것도 없다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 15,
    textId: 77,
    source: '}벽 안에 파인 부분이 있어 살펴보았지만 아무 것도 없었다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321 + ROP1-B398',
    mapId: 24,
    textId: 2,
    source: '}방금전까지 아무 것도 없던 벽에 글이 적혀 있다.&',
    fixes: Object.freeze([
      Object.freeze(['아무 것', '아무것']),
      // Approved ROP1-B398 (S09-06): the APK serves '방금전까지' verbatim; the port serves '방금 전까지'.
      Object.freeze(['방금전까지', '방금 전까지']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 26,
    textId: 36,
    source: '}유리장 뒤에는 아무 것도 없었다.;긴장이 풀려 가쁜 숨이 터져나왔다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 13,
    source: '}유리장 뒤에는 아무 것도 없었다.&',
    fixes: Object.freeze([Object.freeze(['아무 것', '아무것'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 0,
    textId: 17,
    source: '}나와 승아는 그 날의 일 이후로 치유되지 않는 [폐소공포증]을 갖고 있다. 괜찮을까..&',
    fixes: Object.freeze([Object.freeze(['그 날', '그날'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 113,
    textId: 10,
    source: '}그 날 이후, 지금까지 고통을 잊고 살아가고자 오랜 시간이 걸렸다.&',
    fixes: Object.freeze([Object.freeze(['그 날', '그날'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 117,
    textId: 58,
    source: '그 날의 사고는 나와 내 가족의 모든 것을 앗아갔다.',
    fixes: Object.freeze([Object.freeze(['그 날', '그날'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 0,
    textId: 72,
    source: '}저쪽에서 바라보던 은영씨가 조용히 말하자 모두 그 쪽을 보았다.&',
    fixes: Object.freeze([Object.freeze(['그 쪽', '그쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 100,
    textId: 21,
    source: '}다들 멍하니 고개를 저었다. 갑자기 들어온 빛 때문에 그 쪽을 제대로 보지 못한 거겠지.&',
    fixes: Object.freeze([Object.freeze(['그 쪽', '그쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 33,
    textId: 32,
    source: '갑자기 저 쪽에서 시커먼 게 빛나더군.',
    fixes: Object.freeze([Object.freeze(['저 쪽', '저쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 31,
    textId: 95,
    source: '}책상의 저쪽 면이 썩은 것에 비해 이 쪽은 상태가 좋다.&',
    fixes: Object.freeze([Object.freeze(['이 쪽', '이쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 6,
    source: '이 쪽이 수상하....?!',
    fixes: Object.freeze([Object.freeze(['이 쪽', '이쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 19,
    textId: 55,
    source: '}선호씨는 거울 왼쪽의 벽을 이리저리 조사하며 돌더니 한 쪽에 멈췄다.&',
    fixes: Object.freeze([Object.freeze(['한 쪽', '한쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 111,
    textId: 4,
    source: '}지애씨가 한 쪽에 창백하게 서 있다.&',
    fixes: Object.freeze([Object.freeze(['한 쪽', '한쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 111,
    textId: 46,
    source: '}한 쪽에서 창백하게 서 있는 지애씨가 눈에 띄었다.&',
    fixes: Object.freeze([Object.freeze(['한 쪽', '한쪽'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 24,
    textId: 77,
    source: '}하긴, 우리는 모두의 시체를 확인했다. 그 중에 죽음을 가장할 만한 상황은 없었다고 생각한다.&',
    fixes: Object.freeze([Object.freeze(['그 중에', '그중에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 113,
    textId: 15,
    source: '}그 동안 많은 사람들에게 이 이야기를 했지만, 도의적인 책임을 묻는 냉담한 반응만이 돌아왔을 뿐이었다.&',
    fixes: Object.freeze([Object.freeze(['그 동안', '그동안'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 117,
    textId: 107,
    source: '그 다음에도 시체를 옮겨놓고, 허강민이 불침번을 서는 동안 윤지애를 살해하고, 3층에선 가스를 세팅하느라 바빴겠지.',
    fixes: Object.freeze([Object.freeze(['그 다음', '그다음'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 31,
    textId: 16,
    source: '}군데 군데 부서지기 직전이라 매우 불안해 보인다.&',
    fixes: Object.freeze([Object.freeze(['군데 군데', '군데군데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 0,
    textId: 84,
    source: '..처음 정신을 차렸을 때, 눈 앞에 떨어져 있었어.',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 21,
    textId: 0,
    source: '}눈 앞에 쓰러진 승아가 보인다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 31,
    textId: 56,
    source: '}곧이어 가슴에서 뿜어져 나오는 새빨간 선혈이 눈 앞을 뒤덮었다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 50,
    textId: 140,
    source: '}왠지 오덕한 끝마디를 남기는 제작자를 끝으로 눈 앞이 천천히 어두워졌다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 101,
    textId: 54,
    source: '정말 띨띨한 대답이군.;다른 거 말고 눈 앞의 상황부터 집중하라고!',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 102,
    textId: 118,
    source: '}발버둥도 소용없이, 다시 거대한 그림자가 눈 앞을 덮쳤다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 108,
    textId: 78,
    source: '눈 앞에 쓰러진 채;신음하는 사람은;..선호씨였다.',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 46,
    source: '}뿌리칠 새도 없이 달려든 그림자가 눈 앞을 채우는 순간, 참을 수 없는 고통이 몰려왔다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 63,
    source: '태현이를 믿었는데.. 눈 앞에서 보고 나니 아무것도 믿을 수 없어져서..',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 68,
    source: '}나는 눈 앞의 불안에 빠져, 그녀 안에서 무언가가 부서질 때까지 방치했다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 76,
    source: '}승아의 뒤로 검은 그림자가 다가오는 것을 마지막으로 눈 앞이 어두워졌다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 88,
    source: '}눈 앞에 선호씨가 서 있다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 109,
    textId: 102,
    source: '}눈 앞에는 무열씨가 얼굴을 감싸쥐고 앉아 있었다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 114,
    textId: 52,
    source: '}흐릿한 눈 앞에 하나 둘씩 쓰러지는 사람들의 그림자가 보였다.&',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 116,
    textId: 33,
    source: '기둥에 깔려서 납작해진 정은영이, 눈 앞에서 총을 겨누고 있다?',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 116,
    textId: 50,
    source: '깔려죽은 자가 눈 앞에 서 있다고?',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 116,
    textId: 180,
    source: '..눈 앞에서 목이 부러져 죽은 여자가 다시 살아나 윤지애를 죽였다고?',
    fixes: Object.freeze([Object.freeze(['눈 앞', '눈앞'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 24,
    textId: 9,
    source: '다들 조심하는 게 좋아. 어둠 속에서는 자신이 무서워 하는 걸 보게 되어있지.',
    fixes: Object.freeze([Object.freeze(['무서워 하는', '무서워하는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321 + ROP1-B375',
    mapId: 50,
    textId: 30,
    source: '{이런 성격나쁜 중년에 대해 궁금해 하는 사람도 있다니 놀라울 따름이네요.&',
    fixes: Object.freeze([
      Object.freeze(['궁금해 하는', '궁금해하는']),
      // Approved ROP1-B375 (S10-V04): the APK serves '성격나쁜'; the port serves '성격 나쁜'.
      Object.freeze(['성격나쁜', '성격 나쁜']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 33,
    textId: 16,
    source: '나름 재주가 있는 것 같은데, 함께 일 해볼 생각 없나.',
    fixes: Object.freeze([Object.freeze(['함께 일 해볼', '함께 일해 볼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321 + ROP1-B353 + ROP1-B362',
    mapId: 2,
    textId: 19,
    source: '}한 순간의 잘못으로 모든 게 잘못될 수 있다.;그 때의 그 일 처럼..&',
    fixes: Object.freeze([
      Object.freeze(['그 때', '그때']),
      // Approved ROP1-B353 (S09-V01): the APK serves '그 일 처럼'; the port serves '그 일처럼'.
      Object.freeze(['그 일 처럼', '그 일처럼']),
      // Approved ROP1-B362 (S20-01): the APK serves '한 순간'; the port serves '한순간'.
      Object.freeze(['한 순간', '한순간']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 100,
    textId: 19,
    source: '분명히 중간에 문이 열렸었지. 그 때 저지른 건가..',
    fixes: Object.freeze([Object.freeze(['그 때', '그때'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B321',
    mapId: 103,
    textId: 36,
    source: '}다시 기억을 되돌려 그 때의 일을 떠올렸다.&',
    fixes: Object.freeze([Object.freeze(['그 때', '그때'])]),
  }),

  // Approved ROP1-B322 (S20-08): the APK EventMgr_getString 0x35280 and
  // CSV_getText 0x4a7a4 serve the adjectives '같다'/'없다' joined to the
  // preceding noun ('스위치같은', '열쇠같은', '재수없는', '이상없어요', ...)
  // verbatim; the port serves '종이 같은' / '스위치 같은' / '재수 없는' /
  // '이상 없어요' forms for those map/text ids and keyword 27 only
  // (a box that would change lines or push punctuation to a line start
  // is left as shipped).
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 1,
    textId: 90,
    source: '심지 부분이.. 마치 말아놓은 종이같은데요?',
    fixes: Object.freeze([Object.freeze(['종이같은', '종이 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 1,
    textId: 104,
    source: '심지 부분이.. 마치 말아놓은 종이같은데?',
    fixes: Object.freeze([Object.freeze(['종이같은', '종이 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 2,
    textId: 13,
    source: '어딘가 불을 켤 수 있는 스위치같은 게 있지 않을까?',
    fixes: Object.freeze([Object.freeze(['스위치같은', '스위치 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 15,
    textId: 18,
    source: '불을 켤 스위치같은 건 없나?',
    fixes: Object.freeze([Object.freeze(['스위치같은', '스위치 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 18,
    textId: 11,
    source: '}벽을 쓰다듬으며 살펴보는데 작은 돌기같은 게 느껴졌다.&',
    fixes: Object.freeze([Object.freeze(['돌기같은', '돌기 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 19,
    textId: 14,
    source: '}마치 우리의 제사를 지내겠다는 의미같다. 악취미적인 발상이다..&',
    fixes: Object.freeze([Object.freeze(['의미같다', '의미 같다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 27,
    textId: 28,
    source: '비닐 뭉치같은 게 들어있는데요.',
    fixes: Object.freeze([Object.freeze(['뭉치같은', '뭉치 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 29,
    textId: 24,
    source: '거기가 핵심같은데 비어 있단 말이지. 끼울 만한 거 없나?',
    fixes: Object.freeze([Object.freeze(['핵심같은', '핵심 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 50,
    textId: 122,
    source: '}제작자는 무릎을 꿇으며 닭똥같은 눈물을 흘렸다.&',
    fixes: Object.freeze([Object.freeze(['닭똥같은', '닭똥 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 51,
    textId: 84,
    source: '혹시 여기 나가는 힌트같은 게 있을지도 몰라.',
    fixes: Object.freeze([Object.freeze(['힌트같은', '힌트 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 104,
    textId: 3,
    source: '하지만 방들은 모두 조사했어요. 비밀통로같은 건 없었구요.',
    fixes: Object.freeze([Object.freeze(['비밀통로같은', '비밀통로 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 104,
    textId: 54,
    source: '하지만 아까 방은 모두 조사했어요. 비밀통로같은 건 없었구요.',
    fixes: Object.freeze([Object.freeze(['비밀통로같은', '비밀통로 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 113,
    textId: 22,
    source: '됐어. 어차피 자네같은 사람의 사연이래봐야 변변찮은 것이겠지.',
    fixes: Object.freeze([Object.freeze(['자네같은', '자네 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 117,
    textId: 71,
    source: '..이런 저런 쓰레기같은 놈들이 많다는 건 나도 알아.',
    fixes: Object.freeze([Object.freeze(['쓰레기같은', '쓰레기 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 1,
    textId: 64,
    source: '}별다른 특징없는 낡은 책꽂이다.&',
    fixes: Object.freeze([Object.freeze(['특징없는', '특징 없는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 5,
    textId: 28,
    source: '}지애씨는 아무런 대꾸없이 자리를 떠났다.&',
    fixes: Object.freeze([Object.freeze(['대꾸없이', '대꾸 없이'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 32,
    textId: 24,
    source: '이 자리는 이상없어요!',
    fixes: Object.freeze([Object.freeze(['이상없어', '이상 없어'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 32,
    textId: 38,
    source: '..여기도 이상없어요!',
    fixes: Object.freeze([Object.freeze(['이상없어', '이상 없어'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 32,
    textId: 51,
    source: '여기도 이상없어요!',
    fixes: Object.freeze([Object.freeze(['이상없어', '이상 없어'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 51,
    textId: 6,
    source: '}게다가 모두 아무런 이의없이 조사를 시작하고 있어?!&',
    fixes: Object.freeze([Object.freeze(['이의없이', '이의 없이'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 117,
    textId: 69,
    source: '임선호 역시 반성없이 껄렁대며 살아가고 있었고.',
    fixes: Object.freeze([Object.freeze(['반성없이', '반성 없이'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 118,
    textId: 84,
    source: '양심없는 것들.',
    fixes: Object.freeze([Object.freeze(['양심없는', '양심 없는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B322',
    mapId: 118,
    textId: 85,
    source: '..제목을 [양심없는 것들]로 하려고 했다고?!',
    fixes: Object.freeze([Object.freeze(['양심없는', '양심 없는'])]),
  }),
  // Approved ROP1-B331 (S19-V01): the APK EventMgr_getString 0x35280 serves
  // the second-cycle opening strings verbatim with spacing slips; the port
  // serves the standard spaced forms for those map/text ids only.
  Object.freeze({
    approvedId: 'ROP1-B331',
    mapId: 105,
    textId: 7,
    source: '}대신 가져온 금연껌을 몇 개 쥐고 털어넣었다.&',
    fixes: Object.freeze([Object.freeze(['털어넣었다', '털어 넣었다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B331',
    mapId: 106,
    textId: 37,
    source: '{[SYSTEM : 2회차 키워드(1/3)]&;;2회차부터 적용되는 키워드 입수방법의 변경점.;방에 처음 들어가면 해당 방에서 입수할 수 있는 키워드의 리스트가 [미입수 키워드]로 등록됨.',
    fixes: Object.freeze([Object.freeze(['입수방법', '입수 방법'])]),
  }),
  // Approved ROP1-B332 (S19-V02): the APK EventMgr_getString 0x35280 serves
  // the first-room tutorials spaced '단축 아이콘' while keyword pages and
  // other tutorials write '단축아이콘'; the port serves the solid spelling
  // for map 0 text 86 only (0:86 composes with ROP1-B163's icon letter via
  // servedDialogueText order: tutorial first, then opening; 0:36's B332 pair
  // is merged with ROP1-B319 at that entry).
  Object.freeze({
    approvedId: 'ROP1-B163 + ROP1-B332',
    mapId: 0,
    textId: 86,
    source: '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축 아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    fixes: Object.freeze([
      // Approved ROP1-B332 (S19-V02) second pair only: '단축 아이콘 d:'
      // is left spaced as shipped because solidifying it wraps '-조사'
      // (hyphen at line start) at width 218 (L2 212 -> 216 pulling '서').
      Object.freeze(['단축 아이콘 e:', '단축아이콘 e:']),
    ]),
  }),
  // Approved ROP1-B335 (S11-R30-03): the APK EventMgr_getString 0x35280
  // serves map 1 string 6 '이빠진 톱이긴 하지만, 이건 나무니까 어떻게든
  // 자를 수 있겠지.' verbatim; the port serves '이 빠진 톱이긴 하지만, ...'
  // for that map/text id only (2 lines before and after at width 218).
  Object.freeze({
    approvedId: 'ROP1-B335',
    mapId: 1,
    textId: 6,
    source: '이빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.',
    fixes: Object.freeze([Object.freeze(['이빠진', '이 빠진'])]),
  }),
  // Approved ROP1-B349 (S09-01): the APK serves '; ' verbatim and the word-reveal stalls one tick on it; the port serves ';' for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B349',
    mapId: 1,
    textId: 85,
    source: '}아직은 아무런 일도 일어나지 않았지만.. 계속해서 느껴지는 목 뒤의 서늘한 느낌.; 이건 분명히 살기다.&',
    fixes: Object.freeze([Object.freeze(['.; 이건', '.;이건'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B349',
    mapId: 4,
    textId: 68,
    source: '}문 위에 작은 장치가 있다.; 가까스로 올라가 살펴보았지만 작동되지 않았다.&',
    fixes: Object.freeze([Object.freeze(['.; 가까스로', '.;가까스로'])]),
  }),
  // Approved ROP1-B350 (S09-02): the APK serves a stray trailing ']'; the port drops it for 109:105 only.
  Object.freeze({
    approvedId: 'ROP1-B350',
    mapId: 109,
    textId: 105,
    source: '어떻게 된 일이지?..아까 제가 돌아봤을 때는 뒤에 아무도..]',
    fixes: Object.freeze([Object.freeze(['아무도..]', '아무도..'])]),
  }),
  // Approved ROP1-B351 (S09-03): the APK serves '천정', '격양', '있다던가', '꺽쇠'; the port serves '천장', '격앙', '있다든가', '꺾쇠' for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B351 + ROP1-B358',
    mapId: 10,
    textId: 35,
    source: '}천정에 먼지쌓인 작은 조명이 매달려 있다. 깨어진 유리가 으스스한 느낌을 주었다.&',
    fixes: Object.freeze([
      Object.freeze(['천정', '천장']),
      // Approved ROP1-B358 (S09-V06): the APK serves '먼지쌓인'; the port serves '먼지 쌓인'.
      Object.freeze(['먼지쌓인', '먼지 쌓인']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 15,
    textId: 13,
    source: '}발목이 조금 아프긴 했지만, 천정은 다행히 생각보다 높지 않았다.&',
    fixes: Object.freeze([Object.freeze(['천정', '천장'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 18,
    textId: 1,
    source: '그건 아마도 천정이 내려오면서 난 자국이었을 거야.',
    fixes: Object.freeze([Object.freeze(['천정', '천장'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 20,
    textId: 29,
    source: '}더 안쪽에는 은영씨의 얼굴이 보인다.;내려온 천정과 바닥 사이에 끼인 그녀의 표정은 고통에 일그러져 있었다.&',
    fixes: Object.freeze([Object.freeze(['천정', '천장'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 20,
    textId: 47,
    source: '}회전해 온 방은 천정이 내려와 바닥에 닿을 듯 가까워져 있었다.&',
    fixes: Object.freeze([Object.freeze(['천정', '천장'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 25,
    textId: 24,
    source: '}무열씨의 말대로 천정에서 들어온 전선이 장식장의 뒤쪽으로 들어가 있었다.&',
    fixes: Object.freeze([Object.freeze(['천정', '천장'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 110,
    textId: 31,
    source: '}다시 자리에 누워 조용히 천정을 바라보았다.&',
    fixes: Object.freeze([Object.freeze(['천정', '천장'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 51,
    textId: 56,
    source: '}갑자기 격양된 은영씨의 얼굴이 나타났다.&',
    fixes: Object.freeze([Object.freeze(['격양', '격앙'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 108,
    textId: 31,
    source: '}선호씨의 격양된 목소리가 방 안을 울렸다.&',
    fixes: Object.freeze([Object.freeze(['격양', '격앙'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B351',
    mapId: 109,
    textId: 110,
    source: '우리가 마신 가스에 환각 성분이 있다던가..',
    fixes: Object.freeze([Object.freeze(['있다던가', '있다든가'])]),
  }),
  // Approved ROP1-B352 (S09-04): the APK serves '브랜드샵'; the port serves '브랜드숍' for 113:40 only.
  Object.freeze({
    approvedId: 'ROP1-B352',
    mapId: 113,
    textId: 40,
    source: '고가 브랜드샵의 명함이지. 다희씨의 이름이 적힌.',
    fixes: Object.freeze([Object.freeze(['브랜드샵', '브랜드숍'])]),
  }),
  // Approved ROP1-B353 (S09-V01): the APK serves '있을리가', '구멍 뿐', '음식들 뿐', '그 일 처럼', '그럴리가요', '쓸만한거', '그런거에'; the port serves the standard spacing for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B353',
    mapId: 50,
    textId: 151,
    source: '{[SYSTEM : 제작자]&;;제작자..정확히 기획자는 그리 잘난 얼굴은 아닙니다.;못생겨서 죄송합니다.;-위 내용은 키워드로 다시 확인할 수 있을리가 없습니다.',
    fixes: Object.freeze([Object.freeze(['있을리가', '있을 리가'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B353',
    mapId: 15,
    textId: 41,
    source: '}남은 곳은 이 구멍 뿐..;구멍에 손가락을 넣어 보았다.&',
    fixes: Object.freeze([Object.freeze(['구멍 뿐', '구멍뿐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B353',
    mapId: 28,
    textId: 2,
    source: '}안에는 온통 상한 음식들 뿐이다.&',
    fixes: Object.freeze([Object.freeze(['음식들 뿐', '음식들뿐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B353',
    mapId: 51,
    textId: 13,
    source: '헉 그럴리가요 우리는 매우 즐겁게 작업하고 있답니다 하하호호',
    fixes: Object.freeze([Object.freeze(['그럴리가요', '그럴 리가요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B353',
    mapId: 1,
    textId: 4,
    source: '아 거 시끄럽네. 힘 남아돌면 뭐 쓸만한거 있는지나 좀 살피봐라!',
    fixes: Object.freeze([Object.freeze(['쓸만한거', '쓸만한 거'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B353',
    mapId: 10,
    textId: 12,
    source: '이친구야, 그런거에 감탄하고 있을 때가 아니지.',
    fixes: Object.freeze([Object.freeze(['그런거에', '그런 거에'])]),
  }),
  // Approved ROP1-B354 (S09-V02): the APK serves split '뻔 했다', '척 하고', '법 하겠군요'; the port serves the joined auxiliaries for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 18,
    textId: 24,
    source: '}방 전체가 크게 흔들리는 바람에 중심을 잃고 넘어질 뻔 했다.&',
    fixes: Object.freeze([Object.freeze(['뻔 했다', '뻔했다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 33,
    textId: 89,
    source: '나를 실망시키는군. 재미있는 전개가 될 뻔 했는데 아쉬워.',
    fixes: Object.freeze([Object.freeze(['뻔 했는데', '뻔했는데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 51,
    textId: 186,
    source: '으악!!! 심장마비 걸릴 뻔 했잖아!!!',
    fixes: Object.freeze([Object.freeze(['뻔 했잖아', '뻔했잖아'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 116,
    textId: 35,
    source: '..날 실망시키는군. 재미있는 전개가 될 뻔 했는데 아쉬워.',
    fixes: Object.freeze([Object.freeze(['뻔 했는데', '뻔했는데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 116,
    textId: 39,
    source: '재미있는 전개가 될 뻔 했는데 아쉬워.',
    fixes: Object.freeze([Object.freeze(['뻔 했는데', '뻔했는데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 116,
    textId: 42,
    source: '나를 실망시키는군. 재미있는 전개가 될 뻔 했는데 아쉬워.',
    fixes: Object.freeze([Object.freeze(['뻔 했는데', '뻔했는데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 24,
    textId: 73,
    source: '}어쩌면 죽은 척 하고 어딘가에 숨어서 우리를 지켜보고 있는 건 아닐까?&',
    fixes: Object.freeze([Object.freeze(['척 하고', '척하고'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 33,
    textId: 72,
    source: '남의 죽음을 방관해놓고 인간애가 넘치는 척 하는 네 위선..',
    fixes: Object.freeze([Object.freeze(['척 하는', '척하는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B354',
    mapId: 16,
    textId: 24,
    source: '주택이고 건물이고 가리지 않고 많이도 쓰러졌었으니, 저렇게 마네킹 쌓여있는 것만 봐도 뒷골이 땡길 법 하겠군요.',
    fixes: Object.freeze([Object.freeze(['법 하겠군요', '법하겠군요'])]),
  }),
  // Approved ROP1-B355 (S09-V03): the APK serves joined negations '안돼', '안되지', '안됩니까' and '안그래도'; the port serves spaced '안 돼', '안 되지', '안 됩니까', '안 그래도' for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 0,
    textId: 34,
    source: '같은 배를 탔는데 이름 정도는 알아야 안되겠나?',
    fixes: Object.freeze([Object.freeze(['안되겠나', '안 되겠나'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 7,
    textId: 27,
    source: '..때를 놓치면 안되지.&',
    fixes: Object.freeze([Object.freeze(['안되지', '안 되지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 117,
    textId: 99,
    source: '방금 죽은 시체가 그렇게 딱딱하고 차갑게 말라붙는다니 말이 안되지.',
    fixes: Object.freeze([Object.freeze(['안되지', '안 되지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 118,
    textId: 46,
    source: '어허 남의 물건에 손을 대면 안되지요!',
    fixes: Object.freeze([Object.freeze(['안되지요', '안 되지요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 47,
    textId: 18,
    source: '{목소리가 그것밖에 안됩니까?&',
    fixes: Object.freeze([Object.freeze(['안됩니까', '안 됩니까'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 114,
    textId: 37,
    source: '..이제 이것 좀 풀어주면 안됩니까?',
    fixes: Object.freeze([Object.freeze(['안됩니까', '안 됩니까'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 2,
    textId: 0,
    source: '앞이 잘 안보이는걸.',
    fixes: Object.freeze([Object.freeze(['안보이는걸', '안 보이는걸'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 117,
    textId: 9,
    source: '자, 악당에다가 아무것도 안한 선호씨가 문 좀 열어봐.',
    fixes: Object.freeze([Object.freeze(['안한', '안 한'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 2,
    textId: 2,
    source: '성큼성큼들 걷자고, 안그래도 요즘 바쁜데 허비할 시간 없어.',
    fixes: Object.freeze([Object.freeze(['안그래도', '안 그래도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355 + ROP1-B364',
    mapId: 47,
    textId: 23,
    source: '{이런식으로 하시면 못들어 오시지 말입니다?&',
    fixes: Object.freeze([
      Object.freeze(['못들어 오시지', '못 들어오시지']),
      // Approved ROP1-B364 (S20-03): the APK serves '이런식'; the port serves '이런 식'.
      Object.freeze(['이런식', '이런 식']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 12,
    textId: 54,
    source: '말도 안돼...',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 21,
    textId: 76,
    source: '안돼..!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 26,
    textId: 29,
    source: '}안돼.. 들키겠다..!&',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 31,
    textId: 65,
    source: '안돼...! 이럴 수는 없어!!!!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 32,
    textId: 43,
    source: '안돼!!!!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 33,
    textId: 68,
    source: '}안돼, 이대로는 무열씨가 죽을지도 모른다..!&',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 50,
    textId: 149,
    source: '안돼, 이 문제 물러!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 51,
    textId: 178,
    source: '안돼! 기다려어어어!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 100,
    textId: 4,
    source: '젠장, 안돼!!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 110,
    textId: 11,
    source: '혹시, 감기라도 걸린 거 아냐? 아프면 안돼!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 114,
    textId: 39,
    source: '그건 안돼요.',
    fixes: Object.freeze([Object.freeze(['안돼요', '안 돼요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 114,
    textId: 45,
    source: '안돼! 저 사람 잡아요!!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 117,
    textId: 12,
    source: '...안돼, 사,살려줘..!',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B355',
    mapId: 117,
    textId: 16,
    source: '안돼요!',
    fixes: Object.freeze([Object.freeze(['안돼요', '안 돼요'])]),
  }),
  // Approved ROP1-B356 (S09-V04): the APK serves '멋적게'; the port serves '멋쩍게' for 33:19 only.
  Object.freeze({
    approvedId: 'ROP1-B356',
    mapId: 33,
    textId: 19,
    source: '}멋적게 웃으며, 한쪽 어깨로 무열씨를 부축했다.&',
    fixes: Object.freeze([Object.freeze(['멋적게', '멋쩍게'])]),
  }),
  // Approved ROP1-B357 (S09-V05): the APK serves split '별 다른', '별 일'; the port serves '별다른', '별일' for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B357',
    mapId: 9,
    textId: 40,
    source: '}낡은 소파의 시트를 들어보고, 밑도 살펴보았으나 별 다른 건 찾을 수 없었다.&',
    fixes: Object.freeze([Object.freeze(['별 다른', '별다른'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B357',
    mapId: 11,
    textId: 15,
    source: '}낡은 소파의 시트를 들어보고, 밑도 살펴보았으나 별 다른 건 찾을 수 없었다.&',
    fixes: Object.freeze([Object.freeze(['별 다른', '별다른'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B357',
    mapId: 32,
    textId: 85,
    source: '}부서진 박스에는 이제 별 다른 게 없다.&',
    fixes: Object.freeze([Object.freeze(['별 다른', '별다른'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B357',
    mapId: 103,
    textId: 59,
    source: '별 일 없었지?',
    fixes: Object.freeze([Object.freeze(['별 일', '별일'])]),
  }),
  // Approved ROP1-B358 (S09-V06): the APK serves joined '먼지쌓인', '살기어린', '말좀', '아무리봐도', '정신차려', '신경쓰이는'; the port serves the spaced standard for those ids only.
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 9,
    textId: 41,
    source: '}먼지쌓인 낡은 소파다.&',
    fixes: Object.freeze([Object.freeze(['먼지쌓인', '먼지 쌓인'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 0,
    textId: 61,
    source: '}살기어린 저주의 말이다.;자신도 모르게 손이 떨렸다.&',
    fixes: Object.freeze([Object.freeze(['살기어린', '살기 어린'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358 + ROP1-B362',
    mapId: 23,
    textId: 6,
    source: '}돌연 눈 앞에 살기어린 인기척이 느껴졌다.&',
    fixes: Object.freeze([
      Object.freeze(['살기어린', '살기 어린']),
      // Approved ROP1-B362 (S20-01): the APK serves '눈 앞'; the port serves '눈앞'.
      Object.freeze(['눈 앞', '눈앞']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 100,
    textId: 0,
    source: '내가 비타민이 부족한 건지 아니면 여기가 캄캄한 건지 누가 말좀 해봐.',
    fixes: Object.freeze([Object.freeze(['말좀', '말 좀'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 50,
    textId: 95,
    source: '승아야, 정신차려!!',
    fixes: Object.freeze([Object.freeze(['정신차려', '정신 차려'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 101,
    textId: 8,
    source: '모두 정신차려요!!',
    fixes: Object.freeze([Object.freeze(['정신차려요', '정신 차려요'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 109,
    textId: 100,
    source: '태현아, 정신차려!!',
    fixes: Object.freeze([Object.freeze(['정신차려', '정신 차려'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 1,
    textId: 61,
    source: '맞는 말이야. 어렵게 해 놓은 게 오히려 신경쓰이는 전개지.',
    fixes: Object.freeze([Object.freeze(['신경쓰이는', '신경 쓰이는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B358',
    mapId: 19,
    textId: 30,
    source: '}이 조각만 뒷부분이 둥그렇게 다듬어져 있는 느낌이라 신경쓰인다.&',
    fixes: Object.freeze([Object.freeze(['신경쓰인다', '신경 쓰인다'])]),
  }),
  // Approved ROP1-B362 (S20-01): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (눈 앞->눈앞, 한 마디->한마디, 한 순간->한순간, 어느 새->어느새, 그 사이->그사이, 그 놈->그놈, 저 놈->저놈).
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 23,
    textId: 4,
    source: '}겨우 눈을 뜨고 한 마디 하는 찰나,&',
    fixes: Object.freeze([Object.freeze(['한 마디', '한마디'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 31,
    textId: 57,
    source: '}..그대로 한 마디 남기지도 못하고 숨이 끊어지고 말았다.&',
    fixes: Object.freeze([Object.freeze(['한 마디', '한마디'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 109,
    textId: 74,
    source: '}마지막 힘을 쥐어짜 한 마디를 내뱉었다.&',
    fixes: Object.freeze([Object.freeze(['한 마디', '한마디'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 34,
    textId: 1,
    source: '}돌아가려고 했지만, 어느 새 문이 사라져 있었다.&',
    fixes: Object.freeze([Object.freeze(['어느 새', '어느새'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 9,
    textId: 51,
    source: '우리는 여러 방을 돌아다녔어. 그 사이에 이런 짓을 할 수 있을 기회는 많지.',
    fixes: Object.freeze([Object.freeze(['그 사이', '그사이'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 116,
    textId: 136,
    source: '대화를 나누듯 녹음 테이프를 틀어놓고, 그 사이에 지애씨를 죽인 겁니다.',
    fixes: Object.freeze([Object.freeze(['그 사이', '그사이'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 108,
    textId: 82,
    source: '누가 등 뒤에서 습격해서..기절했다 일어나니 그림자가 있기에 그 놈이라고 생각했는데...',
    fixes: Object.freeze([Object.freeze(['그 놈', '그놈'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B362',
    mapId: 118,
    textId: 53,
    source: '[하무열] 그건 저 놈에게 물어봐!!',
    fixes: Object.freeze([Object.freeze(['저 놈', '저놈'])]),
  }),
  // Approved ROP1-B363 (S20-02): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (안돼->안 돼, 안되잖아->안 되잖아, 안한게->안 한 게, 못쓰게->못 쓰게).
  Object.freeze({
    approvedId: 'ROP1-B363',
    mapId: 2,
    textId: 16,
    source: '안돼..! 이러다간 못 나갈지도 모른다구요!!..',
    fixes: Object.freeze([Object.freeze(['안돼', '안 돼'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B363 + ROP1-B364',
    mapId: 20,
    textId: 38,
    source: '..이건 말도 안돼... 이제 우리들 뿐이야?..',
    fixes: Object.freeze([
      Object.freeze(['안돼', '안 돼']),
      // Approved ROP1-B364 (S20-03): the APK serves '우리들 뿐'; the port serves '우리들뿐'.
      Object.freeze(['우리들 뿐', '우리들뿐']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B363',
    mapId: 5,
    textId: 38,
    source: '아니..그냥 4도라면 힌트가 말이 안되잖아. 무슨 4도라는 거야.',
    fixes: Object.freeze([Object.freeze(['안되잖아', '안 되잖아'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B363 + ROP1-B366',
    mapId: 109,
    textId: 116,
    source: '그래도 칼질 안한게 어디야, 너무 신경쓰지 말게.',
    fixes: Object.freeze([
      Object.freeze(['안한게', '안 한 게']),
      // Approved ROP1-B366 (S20-05): the APK serves '신경쓰지'; the port serves '신경 쓰지'.
      Object.freeze(['신경쓰지', '신경 쓰지']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B363',
    mapId: 0,
    textId: 50,
    source: '}하지만 봉해진 부분에 발라진 접착제가 묻어 커터칼은 못쓰게 되어버렸다.&',
    fixes: Object.freeze([Object.freeze(['못쓰게', '못 쓰게'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B363',
    mapId: 21,
    textId: 32,
    source: '}못쓰게 된 드라이어의 전원선을 뽑고 수조에서 꺼냈다.&',
    fixes: Object.freeze([Object.freeze(['못쓰게', '못 쓰게'])]),
  }),
  // Approved ROP1-B364 (S20-03): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (우리들 뿐->우리들뿐, 게/거/대로/때문에/듯/테다, 한마리도->한 마리도, 한걸음->한 걸음, 몇달간->몇 달간).
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 1,
    textId: 33,
    source: '아, 쪼만한게 디게 무겁네, 놓쳐서 미안타.',
    fixes: Object.freeze([Object.freeze(['쪼만한게', '쪼만한 게'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 30,
    textId: 12,
    source: '..2층을 이야기하는게 아닐까요?',
    fixes: Object.freeze([Object.freeze(['이야기하는게', '이야기하는 게'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 50,
    textId: 96,
    source: '나올 때 권총하고 실탄을 좀 챙겨서 나오는거였는데..',
    fixes: Object.freeze([Object.freeze(['나오는거였는데', '나오는 거였는데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 115,
    textId: 16,
    source: '}승아의 비명 소리다. 저쪽 방에 무슨 일이 생기고 있는게 분명하다.',
    fixes: Object.freeze([Object.freeze(['있는게', '있는 게'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 19,
    textId: 41,
    source: '급한대로 유리조각이라도 쑤셔 넣어봐!',
    fixes: Object.freeze([Object.freeze(['급한대로', '급한 대로'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 19,
    textId: 50,
    source: '급한대로 이거라도!!',
    fixes: Object.freeze([Object.freeze(['급한대로', '급한 대로'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 20,
    textId: 62,
    source: '..아마 생각하시는대로일 겁니다.',
    fixes: Object.freeze([Object.freeze(['생각하시는대로일', '생각하시는 대로일'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 102,
    textId: 75,
    source: '쳇, 좋을대로들 하라고. 난 불만 없으니. 난 맨 왼쪽 방을 쓰지.',
    fixes: Object.freeze([Object.freeze(['좋을대로들', '좋을 대로들'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 108,
    textId: 74,
    source: '}그대로 상대에게 돌진했다. 팔을 들어 막는 상대를 밀치며 닥치는대로 찔러 넣었다.&',
    fixes: Object.freeze([Object.freeze(['닥치는대로', '닥치는 대로'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 12,
    textId: 58,
    source: '중대에 들어온 신병이 가정사정때문에 비실비실하는 꼴을 못 보겠더군.',
    fixes: Object.freeze([Object.freeze(['가정사정때문에', '가정사정 때문에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 102,
    textId: 58,
    source: '..말소리때문에 시끄러워 잘 수가 없군요. 좀 조용히 해 줘요.',
    fixes: Object.freeze([Object.freeze(['말소리때문에', '말소리 때문에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 109,
    textId: 112,
    source: '나는 다리의 통증때문에 증상이 약하게 나타나는지도 몰라.',
    fixes: Object.freeze([Object.freeze(['통증때문에', '통증 때문에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 104,
    textId: 16,
    source: '...아무 일도 없었어요, 개미새끼 한마리도 다가오지 않았다구요!',
    fixes: Object.freeze([Object.freeze(['한마리도', '한 마리도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 32,
    textId: 44,
    source: '}무열씨는 황급히 스위치를 다시 올리려 했지만 쉽지 않은듯 허둥거렸다.&',
    fixes: Object.freeze([Object.freeze(['않은듯', '않은 듯'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 51,
    textId: 78,
    source: '크으으흐흐으..복수할테다!!!',
    fixes: Object.freeze([Object.freeze(['복수할테다', '복수할 테다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 4,
    textId: 23,
    source: '요 몇 개월이 가장 바빴다. 어서 끝내야 된다. 이런소리를 입에 붙이고 살던 양반인데 말이지.',
    fixes: Object.freeze([Object.freeze(['이런소리', '이런 소리'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 4,
    textId: 72,
    source: '그런식으로 하다 고장나는 건 아니겠지?',
    fixes: Object.freeze([Object.freeze(['그런식', '그런 식'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 31,
    textId: 112,
    source: '이런곳일수록 더 들어가고 싶은 법이지.',
    fixes: Object.freeze([Object.freeze(['이런곳', '이런 곳'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B364',
    mapId: 5,
    textId: 21,
    source: '}무열씨가 다시 한걸음 다가가며 말을 이었다.&',
    fixes: Object.freeze([Object.freeze(['한걸음', '한 걸음'])]),
  }),
  // Approved ROP1-B365 (S20-04): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (칠흑같은->칠흑 같은, 재수없게->재수 없게, 쓸모있는->쓸모 있는, 관심있는->관심 있는, 눈치없는->눈치 없는).
  Object.freeze({
    approvedId: 'ROP1-B365',
    mapId: 1,
    textId: 73,
    source: '아..! 됐어요! 중간에 나왔다면서 무슨 중대장 타령이야? 재수없게 아는 척은...',
    fixes: Object.freeze([Object.freeze(['재수없게', '재수 없게'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B365 + ROP1-B366',
    mapId: 22,
    textId: 27,
    source: '}전등을 켜고 칠흑같은 어둠속으로 향했다.&',
    fixes: Object.freeze([
      Object.freeze(['칠흑같은', '칠흑 같은']),
      // Approved ROP1-B366 (S20-05): the APK serves '어둠속'; the port serves '어둠 속'.
      Object.freeze(['어둠속', '어둠 속']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B365 + ROP1-B366',
    mapId: 22,
    textId: 34,
    source: '}불을 밝힌 채 칠흑같은 어둠속으로 향했다.&',
    fixes: Object.freeze([
      Object.freeze(['칠흑같은', '칠흑 같은']),
      // Approved ROP1-B366 (S20-05): the APK serves '어둠속'; the port serves '어둠 속'.
      Object.freeze(['어둠속', '어둠 속']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B365',
    mapId: 110,
    textId: 1,
    source: '}칠흑같은 어둠이 조금씩 눈에 익어갔다.&',
    fixes: Object.freeze([Object.freeze(['칠흑같은', '칠흑 같은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B365',
    mapId: 1,
    textId: 81,
    source: '승아씨, 더 쓸모있는 건 없어?',
    fixes: Object.freeze([Object.freeze(['쓸모있는', '쓸모 있는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B365',
    mapId: 25,
    textId: 39,
    source: '}문을 열어 안을 확인해보았지만 쓸모있는 물건은 찾을 수 없었다.&',
    fixes: Object.freeze([Object.freeze(['쓸모있는', '쓸모 있는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B365',
    mapId: 26,
    textId: 62,
    source: '}문을 열어 안을 확인해보았지만 쓸모있는 물건은 찾을 수 없었다.&',
    fixes: Object.freeze([Object.freeze(['쓸모있는', '쓸모 있는'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B365',
    mapId: 5,
    textId: 19,
    source: '관심있는 거라도 있습니까.',
    fixes: Object.freeze([Object.freeze(['관심있는', '관심 있는'])]),
  }),
  // Approved ROP1-B366 (S20-05): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (어둠속->어둠 속, 서랍안에서->서랍 안에서, -지마->-지 마, 죽지않아->죽지 않아, 아무리봐도->아무리 봐도, 신경쓰지->신경 쓰지, 짜증나는데->짜증 나는데, 이제와서->이제 와서, 심상치않은->심상치 않은).
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 28,
    textId: 13,
    source: '..아무리봐도 날 한번 열어줍쇼 하고 있는 것 같지?',
    fixes: Object.freeze([Object.freeze(['아무리봐도', '아무리 봐도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 51,
    textId: 195,
    source: '}지애씨(의 모습을 한 썬님)의 주변에서 심상치않은 오오라가 피어올랐다.&',
    fixes: Object.freeze([Object.freeze(['심상치않은', '심상치 않은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 28,
    textId: 17,
    source: '}그러자 작은 물체가 서랍안에서 부딪혀 소리를 냈다.&',
    fixes: Object.freeze([Object.freeze(['서랍안에서', '서랍 안에서'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 30,
    textId: 8,
    source: '}[지나온 어둠속으로 돌아가라]고 쓰여 있다.&',
    fixes: Object.freeze([Object.freeze(['어둠속', '어둠 속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 30,
    textId: 15,
    source: '지나온 어둠속으로 돌아가라, 검은 물 밑으로...',
    fixes: Object.freeze([Object.freeze(['어둠속', '어둠 속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 33,
    textId: 92,
    source: '}그림자가 한 발짝 다가오며 어둠속에서 모습을 드러냈다.&',
    fixes: Object.freeze([Object.freeze(['어둠속', '어둠 속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 116,
    textId: 1,
    source: '}그림자가 한 발짝 다가오며 어둠속에서 모습을 드러냈다.&',
    fixes: Object.freeze([Object.freeze(['어둠속', '어둠 속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 107,
    textId: 22,
    source: '}마지막으로 승아의 얼굴을 떠올리고, 끝없는 어둠속으로 빠져 들어갔다.',
    fixes: Object.freeze([Object.freeze(['어둠속', '어둠 속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 109,
    textId: 66,
    source: '}어둠속에서 뚜렷이 보이는 그녀의 공허한 눈동자.&',
    fixes: Object.freeze([Object.freeze(['어둠속', '어둠 속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 118,
    textId: 88,
    source: '..[난 죽지않아].',
    fixes: Object.freeze([Object.freeze(['죽지않아', '죽지 않아'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 4,
    textId: 73,
    source: '다른 방법 있어요? 초치는 소리 하지말고 가만히 있어 봐요!',
    fixes: Object.freeze([Object.freeze(['하지말고', '하지 말고'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 50,
    textId: 76,
    source: '{거기 너! 자꾸 툴툴거리지마!!&',
    fixes: Object.freeze([Object.freeze(['툴툴거리지마', '툴툴거리지 마'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 50,
    textId: 152,
    source: '이런 쓸데없는 걸 시스템 정보로 출력하지마!!?',
    fixes: Object.freeze([Object.freeze(['출력하지마', '출력하지 마'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 108,
    textId: 8,
    source: '진정해! 놈의 수작에 말려들지마!',
    fixes: Object.freeze([Object.freeze(['말려들지마', '말려들지 마'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 118,
    textId: 80,
    source: '하지마!',
    fixes: Object.freeze([Object.freeze(['하지마', '하지 마'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 118,
    textId: 81,
    source: '하지마?',
    fixes: Object.freeze([Object.freeze(['하지마', '하지 마'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 118,
    textId: 96,
    source: '}...무열씨 얼굴로 그런 애교 떨지마..&',
    fixes: Object.freeze([Object.freeze(['떨지마', '떨지 마'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 47,
    textId: 20,
    source: '슬슬 짜증나는데 대성박력으로 암호 복창 못하겠어?',
    fixes: Object.freeze([Object.freeze(['짜증나는데', '짜증 나는데'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B366',
    mapId: 50,
    textId: 135,
    source: '이 방에 들어온 이후로 지금껏 충분히 유치했는데 이제와서 뭔 소리야.&',
    fixes: Object.freeze([Object.freeze(['이제와서', '이제 와서'])]),
  }),
  // Approved ROP1-B367 (S20-06): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (익숙치->익숙지, 띄우고->띠고, 머리속->머릿속, 맞췄나->맞혔나).
  Object.freeze({
    approvedId: 'ROP1-B367',
    mapId: 108,
    textId: 61,
    source: '}어둠에 익숙치 않은 눈으로는 불리하다. 바닥을 기며 손전등을 찾았지만 어디로 갔는지 쉽게 찾을 수 없었다.&',
    fixes: Object.freeze([Object.freeze(['익숙치', '익숙지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B367',
    mapId: 12,
    textId: 64,
    source: '}말을 마치고 얼굴을 든 선호씨의 표정은 지금까지 볼 수 없던 비열한 빛을 띄우고 있었다.&',
    fixes: Object.freeze([Object.freeze(['띄우고', '띠고'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B367',
    mapId: 114,
    textId: 40,
    source: '}선호씨는 눈에 살기를 띄우고 모두를 노려보았다.&',
    fixes: Object.freeze([Object.freeze(['띄우고', '띠고'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B367',
    mapId: 117,
    textId: 63,
    source: '복수. 복수만이 머리속을 메우고 떠나지 않았어..!',
    fixes: Object.freeze([Object.freeze(['머리속', '머릿속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B367',
    mapId: 116,
    textId: 83,
    source: '..맞췄나?',
    fixes: Object.freeze([Object.freeze(['맞췄나', '맞혔나'])]),
  }),
  // Approved ROP1-B368 (S20-V01): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (헤멘->헤맨, 미루어보건데->미루어 보건대).
  Object.freeze({
    approvedId: 'ROP1-B368',
    mapId: 51,
    textId: 159,
    source: '어? 잠깐..그렇다면 우리가 헤멘 맵 전부?',
    fixes: Object.freeze([Object.freeze(['헤멘', '헤맨'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B368',
    mapId: 117,
    textId: 49,
    source: '미루어보건데 임선호가 죽음으로 몰고 간 신병이 고민했던 가정사정은 사고로 인한 것이겠지. 맞나?',
    fixes: Object.freeze([Object.freeze(['미루어보건데', '미루어 보건대'])]),
  }),
  // Approved ROP1-B369 (S20-V02): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (제 3자->제3자, 제 3의 인물->제3의 인물, 수 십->수십).
  Object.freeze({
    approvedId: 'ROP1-B369',
    mapId: 116,
    textId: 43,
    source: '}범인은 우리가 모르는 제 3자임이 분명하다.&',
    fixes: Object.freeze([Object.freeze(['제 3자', '제3자'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B369',
    mapId: 116,
    textId: 44,
    source: '범인은.. 제 3자다. 당신은 우리가 알지 못하는 사람이야.',
    fixes: Object.freeze([Object.freeze(['제 3자', '제3자'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B369',
    mapId: 116,
    textId: 173,
    source: '공범은..우리가 모르는 제 3의 인물이다.',
    fixes: Object.freeze([Object.freeze(['제 3의 인물', '제3의 인물'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B369',
    mapId: 117,
    textId: 104,
    source: '우린 제 3의 인물을 발견하고 김주환이 죽었다고 생각했지.',
    fixes: Object.freeze([Object.freeze(['제 3의 인물', '제3의 인물'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B369',
    mapId: 21,
    textId: 34,
    source: '}수조 안에는 작은 물고기 수 십 마리가 헤엄치고 있다.&',
    fixes: Object.freeze([Object.freeze(['수 십', '수십'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B369',
    mapId: 21,
    textId: 45,
    source: '}수조 안에 물고기 수 십 마리가 헤엄치고 있다.&',
    fixes: Object.freeze([Object.freeze(['수 십', '수십'])]),
  }),
  // Approved ROP1-B370 (S20-V03): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280 / EventMgr_setTextBox 0x36b9c; the port serves the standard spelling for those ids only (안듣네->안 듣네, 뽀갤거->뽀갤 거, 안걸리게->안 걸리게).
  Object.freeze({
    approvedId: 'ROP1-B370',
    mapId: 0,
    textId: 30,
    source: '거 진짜 사람 말 안듣네. 몸뚱아리 날리가 뽀갤거 같았으면 내가 벌써 우째 했제!',
    fixes: Object.freeze([
      Object.freeze(['안듣네', '안 듣네']),
      Object.freeze(['뽀갤거', '뽀갤 거']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B370',
    mapId: 118,
    textId: 68,
    source: '[검은 방]을 구입해 주셔서 감사합니다. ..받은 사람은 형한테 안걸리게 조심하거라.',
    fixes: Object.freeze([Object.freeze(['안걸리게', '안 걸리게'])]),
  }),
  // Approved ROP1-B374 (S10-V03): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280; the port serves the standard spelling for those ids only ('위험해'->'위험에', '여새'->'여세').
  Object.freeze({
    approvedId: 'ROP1-B374',
    mapId: 116,
    textId: 56,
    source: '시작부터 죽은 자가 너희를 위험해 빠뜨렸다?',
    fixes: Object.freeze([Object.freeze(['위험해', '위험에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B374',
    mapId: 109,
    textId: 82,
    source: '}여새를 몰아 고쳐쥔 무기를 들고 달려가려는 찰나,&',
    fixes: Object.freeze([Object.freeze(['여새', '여세'])]),
  }),
  // Approved ROP1-B375 (S10-V04): the APK serves the shipped spacing verbatim via EventMgr_getString 0x35280; the port serves the standard spacing for those ids only ('밑도끝도'->'밑도 끝도', '보기드문'->'보기 드문', '정신나간'->'정신 나간', '자 들'->'자들', '시간동안'->'시간 동안', '모른다고 밖에'->'모른다고밖에', '도망 갔겠지'->'도망갔겠지').
  Object.freeze({
    approvedId: 'ROP1-B375',
    mapId: 10,
    textId: 18,
    source: '}밑도끝도 없이 이거라니 무엇을..?&',
    fixes: Object.freeze([Object.freeze(['밑도끝도', '밑도 끝도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B375',
    mapId: 0,
    textId: 96,
    source: '..이거, 요즘 세상에 보기드문 정신나간 자식 아냐!',
    fixes: Object.freeze([Object.freeze(['보기드문', '보기 드문']), Object.freeze(['정신나간', '정신 나간'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B375',
    mapId: 24,
    textId: 72,
    source: '}..이미 죽은 자 들 안에 범인이 있을지 모른다는 생각을 했다.&',
    fixes: Object.freeze([Object.freeze(['자 들', '자들'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B375',
    mapId: 101,
    textId: 42,
    source: '}길지 않은 시간동안 덩치 큰 주환씨를 해치려면 더 빠른 방법이 있었을 것이다.&',
    fixes: Object.freeze([Object.freeze(['시간동안', '시간 동안'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B375',
    mapId: 33,
    textId: 85,
    source: '}분하지만 아무것도 모른다고 밖에 말할 수 없었다.&',
    fixes: Object.freeze([Object.freeze(['모른다고 밖에', '모른다고밖에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B375',
    mapId: 101,
    textId: 53,
    source: '어딜 가긴, 어디론가 도망 갔겠지. 저 앞의 방도 있고 비밀통로도 있을지 알게 뭐야!',
    fixes: Object.freeze([Object.freeze(['도망 갔겠지', '도망갔겠지'])]),
  }),
  // Approved ROP1-B376 (S17-01): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280; the port serves the standard spelling for those ids only ('경찰정'->'경찰청').
  Object.freeze({
    approvedId: 'ROP1-B376',
    mapId: 112,
    textId: 5,
    source: '소개하지, 이쪽은 경찰정 제일의 형사 김주환.',
    fixes: Object.freeze([Object.freeze(['경찰정', '경찰청'])]),
  }),
  // Approved ROP1-B377 (S17-03): the APK serves the shipped spelling verbatim via EventMgr_getString 0x35280; the port serves the standard spelling for those ids only ('핏자욱이'->'핏자국이').
  Object.freeze({
    approvedId: 'ROP1-B377',
    mapId: 26,
    textId: 2,
    source: '파리한 안색의 얼굴에;검붉은 핏자욱이;엉겨붙어 있다.',
    fixes: Object.freeze([Object.freeze(['핏자욱이', '핏자국이'])]),
  }),
  // Approved ROP1-B378 (S17-04): the APK serves the shipped spacing verbatim via EventMgr_getString 0x35280; the port serves the standard spacing for those ids only ('수십개 수백개 수만개로'->'수십 개 수백 개 수만 개로', '겹쳐보인다'->'겹쳐 보인다').
  Object.freeze({
    approvedId: 'ROP1-B378',
    mapId: 31,
    textId: 55,
    source: '}놀라 달려오는 사람들의 얼굴이 수십개 수백개 수만개로 겹쳐보인다.&',
    fixes: Object.freeze([Object.freeze(['수십개 수백개 수만개로', '수십 개 수백 개 수만 개로']), Object.freeze(['겹쳐보인다', '겹쳐 보인다'])]),
  }),
  // Approved ROP1-B393 (S09-01): the APK serves the shipped dittography verbatim via EventMgr_getString 0x35280; the port serves the standard wording for that id only ('인벤토리에서 아이템 전달할 아이템을'->'인벤토리에서 전달할 아이템을', 10->9 lines on the op39 page).
  Object.freeze({
    approvedId: 'ROP1-B393',
    mapId: 0,
    textId: 11,
    source: '{[SYSTEM : 아이템 전달]&;;아이템을 다른 사람에게 전달해 사용하게 한다.;인벤토리에서 아이템 전달할 아이템을 고른 뒤 팝업에서 전달을 선택하면 나오는 캐릭터 목록에서 사용하게 할 캐릭터를 고른다.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
    fixes: Object.freeze([Object.freeze(['인벤토리에서 아이템 전달할 아이템을', '인벤토리에서 전달할 아이템을'])]),
  }),
  // Approved ROP1-B394 (S09-02): the APK serves the shipped misspelling verbatim via EventMgr_getString 0x35280; the port serves the standard stem for that id only ('몸싸움을 벌어다'->'몸싸움을 벌이다').
  Object.freeze({
    approvedId: 'ROP1-B394',
    mapId: 21,
    textId: 11,
    source: '자,잠깐. 혹시 이 남자가 우리를 초대한 범인이고 강민씨 일행하고 몸싸움을 벌어다 여기 나자빠진 게 아닐까?',
    fixes: Object.freeze([Object.freeze(['몸싸움을 벌어다', '몸싸움을 벌이다'])]),
  }),
  // Approved ROP1-B395 (S09-03): the APK serves the shipped non-standard spelling verbatim via EventMgr_getString 0x35280; the port serves the standard spelling for those ids only ('자욱'->'자국'). Map 26 text 2 was already corrected by ROP1-B377.
  Object.freeze({
    approvedId: 'ROP1-B395',
    mapId: 100,
    textId: 15,
    source: '기괴하게 번진;립스틱 자욱은;창백한 얼굴과;섬뜩한 대구를 이뤘다.',
    fixes: Object.freeze([Object.freeze(['립스틱 자욱은', '립스틱 자국은'])]),
  }),
  // Approved ROP1-B395 (S09-03): forensic caption; same correction as above.
  Object.freeze({
    approvedId: 'ROP1-B395',
    mapId: 104,
    textId: 50,
    source: '하얗게 뒤집힌 눈동자,;가는 목에 난;새파란 자욱.',
    fixes: Object.freeze([Object.freeze(['새파란 자욱.', '새파란 자국.'])]),
  }),
  // Approved ROP1-B396 (S09-04): the APK serves the shipped unbracketed quoting verbatim via EventMgr_getString 0x35280; the port serves the bracketed quoting for that id only ('죽 이라고'->'[죽]이라고', like keyword 18/33).
  Object.freeze({
    approvedId: 'ROP1-B396',
    mapId: 4,
    textId: 11,
    source: '}종이에는 붉은 글씨로 죽 이라고 쓰여 있었다.;편지는 마치 피로 쓴 듯 불길한 기운이 맴돌았다.&',
    fixes: Object.freeze([Object.freeze(['죽 이라고', '[죽]이라고'])]),
  }),
  // Approved ROP1-B397 (S09-05): the APK serves the shipped joined dependent-noun/counter forms verbatim via EventMgr_getString 0x35280; the port serves the standard spaced forms for those ids only. Map 0 text 8 keeps the verb '안되는' per ROP1-B355 ('본적'->'본 적' only). Map 31 text 55 was already corrected by ROP1-B378; keyword 8/34 by ROP1-B388 (S12).
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 0,
    textId: 8,
    source: '해 본적 없는 일인데 잘 안되는 게 당연해.',
    fixes: Object.freeze([Object.freeze(['본적', '본 적'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 3,
    textId: 90,
    source: '}선호씨가 수십번 세차게 문지르자 벽의 어지러운 낙서들이 천천히 지워졌다.&',
    fixes: Object.freeze([Object.freeze(['수십번', '수십 번'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 31,
    textId: 13,
    source: '바람 한번만 잘못 불어도 바로 박살나겠는데 이건.',
    fixes: Object.freeze([Object.freeze(['한번만', '한 번만'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 22,
    textId: 12,
    source: '}방 안쪽에 흉기가 두세개 정도 흩어져 있다.&',
    fixes: Object.freeze([Object.freeze(['두세개', '두세 개'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 9,
    textId: 53,
    source: '자네나 여자친구나 사람 잘 믿는 캐릭터인건 나도 대강 알겠어.',
    fixes: Object.freeze([Object.freeze(['캐릭터인건', '캐릭터인 건'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 50,
    textId: 123,
    source: '너무한건 됐고 정답인지 오답인지나 이야기해 봐.',
    fixes: Object.freeze([Object.freeze(['너무한건', '너무한 건'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 112,
    textId: 70,
    source: '...뭐, 그럼 이렇게 결정된거군.',
    fixes: Object.freeze([Object.freeze(['결정된거군', '결정된 거군'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 51,
    textId: 204,
    source: '후후.. 그럼 회식때 봅시다.',
    fixes: Object.freeze([Object.freeze(['회식때', '회식 때'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B397',
    mapId: 117,
    textId: 46,
    source: '류태현과 여승아는 백화점 붕괴때 매몰되었던 적이 있어.',
    fixes: Object.freeze([Object.freeze(['붕괴때', '붕괴 때'])]),
  }),
  // Approved ROP1-B398 (S09-06): the APK serves the shipped joined location/direction/time nouns verbatim via EventMgr_getString 0x35280; the port serves the standard spaced forms for those ids only. Keyword 74 was already corrected by ROP1-B388 (S12). Map 10 text 2 also carries ROP1-B401 (S09-V03).
  Object.freeze({
    approvedId: 'ROP1-B398',
    mapId: 30,
    textId: 11,
    source: '지나온 어둠속?..',
    fixes: Object.freeze([Object.freeze(['어둠속', '어둠 속'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B398',
    mapId: 100,
    textId: 25,
    source: '}방안은 칠흑처럼 어두웠다.&',
    fixes: Object.freeze([Object.freeze(['방안은', '방 안은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B398',
    mapId: 4,
    textId: 6,
    source: '}방금전까지 이야기를 나누던 주환씨가 이제는 싸늘한 주검이 되어 누워 있다.&',
    fixes: Object.freeze([Object.freeze(['방금전까지', '방금 전까지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B398 + ROP1-B401',
    mapId: 10,
    textId: 2,
    source: '그러고보니..방금전까진 있었는데.',
    fixes: Object.freeze([
      Object.freeze(['방금전까진', '방금 전까진']),
      // Approved ROP1-B401 (S09-V03): the APK serves '그러고보니' verbatim; the port serves '그러고 보니' (the '-고 보다' auxiliary stays spaced).
      Object.freeze(['그러고보니', '그러고 보니']),
    ]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B398',
    mapId: 5,
    textId: 100,
    source: '}다희씨의 시신 가슴쪽에서 작은 종이조각을 찾아냈다.&',
    fixes: Object.freeze([Object.freeze(['가슴쪽에서', '가슴 쪽에서'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B398',
    mapId: 9,
    textId: 52,
    source: '}무열씨는 나의 부축을 받으며 침대쪽에 걸터앉았다.&',
    fixes: Object.freeze([Object.freeze(['침대쪽에', '침대 쪽에'])]),
  }),
  // Approved ROP1-B399 (S09-07): the APK serves the shipped extraneous space before a suffix verbatim via EventMgr_getString 0x35280; the port serves the standard joined form for that id only ('상처 투성이의'->'상처투성이의'). Map 33 text 85 was already corrected by ROP1-B375; keyword 75 by ROP1-B388 (S12).
  Object.freeze({
    approvedId: 'ROP1-B399',
    mapId: 101,
    textId: 1,
    source: '거친 저항의 흔적인;상처 투성이의 팔이;깨끗한 옷 안에서;빠져나와 있다.',
    fixes: Object.freeze([Object.freeze(['상처 투성이의', '상처투성이의'])]),
  }),
  // Approved ROP1-B400 (S09-08): the APK serves the shipped joined interrogative forms verbatim via EventMgr_getString 0x35280; the port serves the standard spaced forms for those ids only. Keyword 64 was already corrected by ROP1-B389 (S12); ending 6 stays as shipped (excluded by the S12 layout rule, tests/rop1-s12-r36-text.test.js).
  Object.freeze({
    approvedId: 'ROP1-B400',
    mapId: 10,
    textId: 0,
    source: '엇, 그런데 선호씨가 어디갔죠?&',
    fixes: Object.freeze([Object.freeze(['어디갔죠', '어디 갔죠'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B400',
    mapId: 108,
    textId: 26,
    source: '하지만, 어디있는지 모르는..으악!',
    fixes: Object.freeze([Object.freeze(['어디있는지', '어디 있는지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B400',
    mapId: 108,
    textId: 60,
    source: '..어..어디지, 어디있지..어디야..!',
    fixes: Object.freeze([Object.freeze(['어디있지', '어디 있지'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B400',
    mapId: 118,
    textId: 52,
    source: '캐릭터 그래픽은 어디갔어요? ..아니, 캐릭터 그래픽? 이게 무슨 말이지?..',
    fixes: Object.freeze([Object.freeze(['어디갔어요', '어디 갔어요'])]),
  }),
  // Approved ROP1-B403 (S20-01): the APK serves the shipped map strings verbatim via EventMgr_getString 0x35280; the port serves the standard forms for those ids only (map 31 text 87 missing adnominal '-는' and split '지도', map 51 text 181 wrong subject particle).
  Object.freeze({
    approvedId: 'ROP1-B403',
    mapId: 31,
    textId: 87,
    source: '}하지만 위에서 스파크가 튀고 있다는 건 감전당할 지도 모른다 걸 의미한다.&',
    fixes: Object.freeze([
      // Approved ROP1-B403 (S20-01): the APK serves '감전당할 지도' split; the port serves '감전당할지도'.
      Object.freeze(['감전당할 지도', '감전당할지도']),
      // Approved ROP1-B403 (S20-01): the APK serves '모른다 걸' without the adnominal '-는'; the port serves '모른다는 걸'.
      Object.freeze(['모른다 걸', '모른다는 걸'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B403',
    mapId: 51,
    textId: 181,
    source: '}방 한쪽에 바이올린에 세워져 있다.&',
    fixes: Object.freeze([
      // Approved ROP1-B403 (S20-01): the APK serves '바이올린에 세워져' with the locative particle; the port serves '바이올린이 세워져'.
      Object.freeze(['바이올린에 세워져', '바이올린이 세워져'])]),
  }),
  // Approved ROP1-B404 (S20-02): the APK serves the shipped map strings verbatim via EventMgr_getString 0x35280; the port serves the standard forms for those ids only (split compound/auxiliary verbs and verb endings).
  Object.freeze({
    approvedId: 'ROP1-B404',
    mapId: 20,
    textId: 30,
    source: '..젠장..이젠 다리가 제대로 구부려 지지도 않는군.',
    fixes: Object.freeze([
      // Approved ROP1-B404 (S20-02): the APK serves '구부려 지지도' split; the port serves '구부려지지도'.
      Object.freeze(['구부려 지지도', '구부려지지도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B404',
    mapId: 5,
    textId: 65,
    source: '}..어쩌면 이 사람은 우리의 생사여부엔 별 관심이 없을 지도 모른다..는 생각이 들었다.&',
    fixes: Object.freeze([
      // Approved ROP1-B404 (S20-02): the APK serves '없을 지도' split; the port serves '없을지도'.
      Object.freeze(['없을 지도', '없을지도'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B404',
    mapId: 32,
    textId: 14,
    source: '}배전반의 칩 중 일부 파손된 게 있어 위험할 지 모른다.&',
    fixes: Object.freeze([
      // Approved ROP1-B404 (S20-02): the APK serves '위험할 지 모른다' split; the port serves '위험할지 모른다'.
      Object.freeze(['위험할 지 모른다', '위험할지 모른다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B404',
    mapId: 103,
    textId: 25,
    source: '}냉정한 외견 안에서 흐르는 사람의 온기, 이 사람도 나와 승아 못지 않은 무게를 지니고 있는 건 아닐까.&',
    fixes: Object.freeze([
      // Approved ROP1-B404 (S20-02): the APK serves '못지 않은' split; the port serves '못지않은'.
      Object.freeze(['못지 않은', '못지않은'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B404',
    mapId: 26,
    textId: 55,
    source: '..다녀 올게!',
    fixes: Object.freeze([
      // Approved ROP1-B404 (S20-02): the APK serves '다녀 올게' split; the port serves '다녀올게'.
      Object.freeze(['다녀 올게', '다녀올게'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B404',
    mapId: 26,
    textId: 69,
    source: '..금방 다녀 올게!',
    fixes: Object.freeze([
      // Approved ROP1-B404 (S20-02): the APK serves '다녀 올게' split; the port serves '다녀올게'.
      Object.freeze(['다녀 올게', '다녀올게'])]),
  }),
  // Approved ROP1-B405 (S20-03): the APK serves the shipped map strings verbatim via EventMgr_getString 0x35280; the port serves the standard forms for those ids only (split '-쯤' and unspaced '한달'). Map 24 text 72 was already corrected by ROP1-B375 (S10-V04).
  Object.freeze({
    approvedId: 'ROP1-B405',
    mapId: 22,
    textId: 14,
    source: '호신용으로 하나 쯤 가지고 있는 게 좋지 않겠어?',
    fixes: Object.freeze([
      // Approved ROP1-B405 (S20-03): the APK serves '하나 쯤' split; the port serves '하나쯤'.
      Object.freeze(['하나 쯤', '하나쯤'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B405',
    mapId: 50,
    textId: 61,
    source: '{출시 한달 전 쯤 XXXX에서 나온 OO이라는 게임 주인공 이름이 태일이었던 겁니다-!!&',
    fixes: Object.freeze([
      // Approved ROP1-B405 (S20-03): the APK serves '한달 전 쯤' joined unit and split suffix; the port serves '한 달 전쯤'.
      Object.freeze(['한달 전 쯤', '한 달 전쯤'])]),
  }),
  // Approved ROP1-B406 (S20-04): the APK serves the shipped map strings verbatim via EventMgr_getString 0x35280; the port serves the standard spaced forms for those ids only (unspaced dependent noun '거' and '따위').
  Object.freeze({
    approvedId: 'ROP1-B406',
    mapId: 1,
    textId: 60,
    source: '하지만 막혀 있는 걸 보면, 안에 도움이 될 게 있을거란 확신이 들어.',
    fixes: Object.freeze([
      // Approved ROP1-B406 (S20-04): the APK serves '있을거란' joined; the port serves '있을 거란'.
      Object.freeze(['있을거란', '있을 거란'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B406',
    mapId: 33,
    textId: 74,
    source: '..아니야! 넌 잘못 알고 있어. 나는..우리는 방관따위 한 적이 없어!',
    fixes: Object.freeze([
      // Approved ROP1-B406 (S20-04): the APK serves '방관따위' joined; the port serves '방관 따위'.
      Object.freeze(['방관따위', '방관 따위'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B406',
    mapId: 33,
    textId: 76,
    source: '..변명따윌 듣겠다고 여태 살려둔 게 아니야.',
    fixes: Object.freeze([
      // Approved ROP1-B406 (S20-04): the APK serves '변명따윌' joined; the port serves '변명 따윌'.
      Object.freeze(['변명따윌', '변명 따윌'])]),
  }),
  // Approved ROP1-B407 (S20-05): the APK serves the shipped map strings verbatim via EventMgr_getString 0x35280; the port serves the standard forms for those ids only (unspaced noun phrases and '-나 보다' auxiliaries). Map 16 text 16 already corrected by ROP1-B319 (S20-05) and extended above; lines decided by ROP1-B398/B400 unchanged.
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 16,
    textId: 18,
    source: '}정가건설은 국내 굴지의 거대 건설기업이다. 그런데 은영씨가 그 둘째딸이라고?',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '둘째딸' joined; the port serves '둘째 딸'.
      Object.freeze(['둘째딸', '둘째 딸'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 24,
    textId: 18,
    source: '}금연껌을 몽땅 입 안에 털어넣고 우적우적 씹었다.&',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '털어넣고' joined; the port serves '털어 넣고'.
      Object.freeze(['털어넣고', '털어 넣고'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 3,
    textId: 78,
    source: '중대장이었을 때 얻은 지식인가보군.',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '지식인가보군' joined; the port serves '지식인가 보군'.
      Object.freeze(['지식인가보군', '지식인가 보군'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 3,
    textId: 84,
    source: '군대들 안 갔다 왔나봐? 이런 것 하나 못하고.',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '왔나봐' joined; the port serves '왔나 봐'.
      Object.freeze(['왔나봐', '왔나 봐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 7,
    textId: 43,
    source: '아무래도 방탄유리인가봐. 이렇게 찍어선 끝이 없겠는데?',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '방탄유리인가봐' joined; the port serves '방탄유리인가 봐'.
      Object.freeze(['방탄유리인가봐', '방탄유리인가 봐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 25,
    textId: 2,
    source: '안쪽에서만 열 수 있는 문이었나보군.',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '문이었나보군' joined; the port serves '문이었나 보군'.
      Object.freeze(['문이었나보군', '문이었나 보군'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 29,
    textId: 3,
    source: '아직까지 장난질 칠 여력이 남았나봐. 자넨 괜찮은가?',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '남았나봐' joined; the port serves '남았나 봐'.
      Object.freeze(['남았나봐', '남았나 봐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 31,
    textId: 99,
    source: '..음, 아무래도 틀렸나봐.',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '틀렸나봐' joined; the port serves '틀렸나 봐'.
      Object.freeze(['틀렸나봐', '틀렸나 봐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B407',
    mapId: 102,
    textId: 60,
    source: '미안, 다른 사람들이 자는 걸 방해하나봐. 나중에 더 이야기하자.',
    fixes: Object.freeze([
      // Approved ROP1-B407 (S20-05): the APK serves '방해하나봐' joined; the port serves '방해하나 봐'.
      Object.freeze(['방해하나봐', '방해하나 봐'])]),
  }),
  // Approved ROP1-B408 (S20-V02): the APK serves the shipped map strings verbatim via EventMgr_getString 0x35280; the port serves the standard forms for those ids only. Map 10 text 2 is ROP1-B401 (S09-V03); 4:14 and 108:66 stay as shipped (wrap-constrained).
  Object.freeze({
    approvedId: 'ROP1-B408',
    mapId: 16,
    textId: 12,
    source: '}..그러고보면 은영씨는 신경질적이고 귀족적이랄까..그런 분위기를 풍기는 사람이다.&',
    fixes: Object.freeze([
      // Approved ROP1-B408 (S20-V02): the APK serves '그러고보면' joined; the port serves '그러고 보면'.
      Object.freeze(['그러고보면', '그러고 보면'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B408',
    mapId: 51,
    textId: 15,
    source: '역시 빡센가봐.',
    fixes: Object.freeze([
      // Approved ROP1-B408 (S20-V02): the APK serves '빡센가봐' joined; the port serves '빡센가 봐'.
      Object.freeze(['빡센가봐', '빡센가 봐'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B408',
    mapId: 21,
    textId: 42,
    source: '이 수조 안에 있는 물고기들은 식인어일지 몰라요. 섣불리 손을 넣었다가는 어떻게 될 지 모릅니다.&',
    fixes: Object.freeze([
      // Approved ROP1-B408 (S20-V02): the APK serves '될 지 모릅니다' split; the port serves '될지 모릅니다'.
      Object.freeze(['될 지 모릅니다', '될지 모릅니다'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B408',
    mapId: 5,
    textId: 53,
    source: '직장으로 복귀한 지 1개월만에 김모양은 다시 자살을 시도했습니다.',
    fixes: Object.freeze([
      // Approved ROP1-B408 (S20-V02): the APK serves '1개월만에' joined; the port serves '1개월 만에'.
      Object.freeze(['1개월만에', '1개월 만에'])]),
  }),
  Object.freeze({
    approvedId: 'ROP1-B408',
    mapId: 100,
    textId: 8,
    source: '직장으로 복귀한 지 1개월만에 김모양은 다시 자살을 시도했습니다.',
    fixes: Object.freeze([
      // Approved ROP1-B408 (S20-V02): the APK serves '1개월만에' joined; the port serves '1개월 만에'.
      Object.freeze(['1개월만에', '1개월 만에'])]),
  }),
]);

/**
 * Approved Pack-1 opening-dialogue corrections (ROP1-B292, ROP1-B293,
 * ROP1-B294, ROP1-B295, ROP1-B297, ROP1-B300, ROP1-B301, ROP1-B302,
 * ROP1-B303, ROP1-B304, ROP1-B305, ROP1-B306, ROP1-B307, ROP1-B308,
 * ROP1-B309, ROP1-B315, ROP1-B316, ROP1-B317, ROP1-B318, ROP1-B319,
 * ROP1-B320, ROP1-B321, ROP1-B322, ROP1-B331, ROP1-B332, ROP1-B335,
 * ROP1-B349, ROP1-B350, ROP1-B351, ROP1-B352, ROP1-B353, ROP1-B354,
 * ROP1-B355, ROP1-B356, ROP1-B357, ROP1-B358, ROP1-B362, ROP1-B363, ROP1-B364, ROP1-B365,
 * ROP1-B366, ROP1-B367, ROP1-B368, ROP1-B369, ROP1-B370):
 * shipped map/text ids served with corrected spellings,
 * spacing, naming and punctuation. Applies only to the exact shipped
 * string of the named map/text id, and only when packId is 1. Omitted
 * mapId/textId still match by exact source text.
 */
export function approvedOpeningText(rawText, {
  packId = 1,
  mapId = null,
  textId = null,
} = {}) {
  if (packId !== 1 || typeof rawText !== 'string') return rawText;
  for (const fix of APPROVED_OPENING_TEXT) {
    if (rawText !== fix.source) continue;
    const idMatch = mapId === fix.mapId && textId === fix.textId;
    const idOmitted = mapId === null && textId === null;
    if (!idMatch && !idOmitted) continue;
    let out = rawText;
    for (const [from, to] of fix.fixes) out = out.replace(from, to);
    return out;
  }
  return rawText;
}

/**
 * The text layout actually lays out: tutorial-icon corrections first, then
 * opening-text corrections (tokenizeRawText's source). The pack-1 typewriter
 * walks this served string, so layout results expose it (layoutText) and the
 * host reveal state tracks it (pagesForDialogue/tickDialogueReveal) instead
 * of the shipped rawText, whose length can differ by a glyph.
 */
export function servedDialogueText(rawText, opts = {}) {
  return approvedOpeningText(approvedTutorialIconText(rawText, opts ?? {}), opts ?? {});
}

/** Whether embedded a..i help-icon mapping stays active for a dialogue box. */
export function isDialogueIconsEnabled({
  packId = 1,
  mapId = null,
  textId = null,
  mode = 0,
  profileId = undefined,
  face = null,
  closeup = null,
} = {}) {
  if (
    packId === 1
    && mapId === STUDIO_ROMANISED_MAP_ID
    && mode === 0
    && !face
    && !closeup
    && (profileId === undefined || Number.isInteger(profileId))
    && STUDIO_ROMANISED_TEXT_IDS.includes(textId)
  ) {
    return false;
  }
  return true;
}

/** Tokenize raw text, preserving every rawIndex. Frozen output. */
export function tokenizeRawText(rawText, opts = {}) {
  if (typeof rawText !== 'string') throw new TypeError('text: rawText must be a string');
  const iconsOpt = opts?.icons ?? opts?.iconsEnabled;
  if (iconsOpt !== undefined && typeof iconsOpt !== 'boolean') {
    throw new TypeError('text: icons must be a boolean');
  }
  const allowIcons = iconsOpt ?? true;
  const sourceText = servedDialogueText(rawText, opts ?? {});
  const tokens = [];
  let i = 0;
  for (const ch of sourceText) {
    if (ch === ';') tokens.push({ type: 'newline', raw: ';', rawIndex: i });
    else if (ch === '&' || ch === '|' || ch === '{' || ch === '}' || ch === '$' || ch === '\\') {
      tokens.push({ type: 'color', color: TEXT_COLORS[ch], raw: ch, rawIndex: i });
    } else if (allowIcons && isIconLetter(ch)) {
      tokens.push({ type: 'icon', index: iconIndexForLetter(ch), letter: ch, raw: ch, rawIndex: i });
    } else {
      tokens.push({ type: 'glyph', char: ch, raw: ch, rawIndex: i });
    }
    i += ch.length;
  }
  return Object.freeze(tokens.map((t) => Object.freeze(t)));
}

/** Resolve one icon DRAW width (real c/RPT1 image width). */
export function getIconAdvance(index, provider) {
  if (!Number.isInteger(index) || index < 0 || index > 8) {
    throw new RangeError('text: icon index must be 0..8');
  }
  if (provider === undefined || provider === null) return ICON_DEFAULT_ADVANCE;
  return resolveWidthProvider(index, provider, 'text: iconWidths');
}

/** Resolve one icon PRINTABLE width (native pagination: ordinary ASCII 7). */
export function getIconPrintableAdvance(index, provider) {
  if (!Number.isInteger(index) || index < 0 || index > 8) {
    throw new RangeError('text: icon index must be 0..8');
  }
  if (provider === undefined || provider === null) return ICON_PRINTABLE_ADVANCE;
  return resolveWidthProvider(index, provider, 'text: iconPrintableWidths');
}

function resolveWidthProvider(index, provider, what) {
  if (typeof provider === 'number') {
    if (!Number.isFinite(provider) || provider < 0) throw new RangeError(`${what} must be >= 0`);
    return Math.trunc(provider);
  }
  if (typeof provider === 'function') {
    const v = provider(index);
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} provider must return >= 0`);
    return Math.trunc(v);
  }
  if (Array.isArray(provider)) {
    const v = provider[index];
    if (v === undefined) return what.includes('Printable') ? ICON_PRINTABLE_ADVANCE : ICON_DEFAULT_ADVANCE;
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} array values must be >= 0`);
    return Math.trunc(v);
  }
  if (typeof provider === 'object') {
    if (typeof provider.get === 'function') {
      const v = provider.get(index);
      if (v === undefined) return what.includes('Printable') ? ICON_PRINTABLE_ADVANCE : ICON_DEFAULT_ADVANCE;
      if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} map values must be >= 0`);
      return Math.trunc(v);
    }
    const v = provider[index];
    if (v === undefined) return what.includes('Printable') ? ICON_PRINTABLE_ADVANCE : ICON_DEFAULT_ADVANCE;
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} values must be >= 0`);
    return Math.trunc(v);
  }
  throw new TypeError(`${what} must be a number, array, map, or function`);
}

function glyphAdvanceOf(ch, font) {
  if (font && typeof font.advanceForChar === 'function') {
    try {
      return font.advanceForChar(ch);
    } catch {
      return KOREAN_FALLBACK_ADVANCE;
    }
  }
  const code = ch.codePointAt(0);
  if (code >= 32 && code <= 126) return ASCII_FALLBACK_ADVANCE;
  return KOREAN_FALLBACK_ADVANCE;
}

function glyphExtentOf(ch, font) {
  if (font && typeof font.extentForChar === 'function') {
    try {
      return font.extentForChar(ch);
    } catch {
      return KOREAN_EXTENT;
    }
  }
  const code = ch.codePointAt(0);
  if (code >= 32 && code <= 126) return ASCII_EXTENT;
  return KOREAN_EXTENT;
}

/** Printable advance (pagination domain): icons count as ASCII 7. */
function printableAdvanceOf(token, font, printableProvider) {
  if (token.type === 'icon') return getIconPrintableAdvance(token.index, printableProvider);
  return glyphAdvanceOf(token.char, font);
}

/** Draw advance (pixel domain): icons use real image widths. */
function drawAdvanceOf(token, font, drawProvider) {
  if (token.type === 'icon') return getIconAdvance(token.index, drawProvider);
  return glyphAdvanceOf(token.char, font);
}

/** Inclusive occupied extent for the native wrap rule (icons: ASCII 6). */
function extentOfToken(token, font) {
  if (token.type === 'icon') return ASCII_EXTENT;
  return glyphExtentOf(token.char, font);
}

/** Chunk flat lines into pages of maxLines (never drops overflow). */
export function paginateLines(lines, maxLines) {
  if (!Array.isArray(lines)) throw new TypeError('text: lines must be an array');
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError('text: maxLines must be >= 1');
  const pages = [];
  for (let i = 0; i < lines.length; i += maxLines) {
    pages.push(Object.freeze(lines.slice(i, i + maxLines).map((l) => Object.freeze(l))));
  }
  if (pages.length === 0) pages.push(Object.freeze([]));
  return Object.freeze(pages.map((linesOf, pageIndex) => {
    const placed = linesOf.map((line, li) => Object.freeze({
      ...line,
      items: Object.freeze(line.items.map((it) => Object.freeze({ ...it, y: li * LINE_HEIGHT }))),
      lineIndex: li,
      pageIndex,
      globalIndex: pageIndex * maxLines + li,
    }));
    return Object.freeze({ pageIndex, lines: placed });
  }));
}

/** Center offset for a line inside a box (native HF_DrawTextAnchorH3 0x47f10-0x47f2c). */
export function centerLineOffset(lineWidth, boxWidth) {
  if (!Number.isFinite(lineWidth) || !Number.isFinite(boxWidth)) {
    throw new TypeError('text: widths must be numbers');
  }
  return (boxWidth - lineWidth) >> 1;
}

/**
 * Lay out raw text into pages of positioned glyph/icon items.
 *
 * Two domains (never collapsed):
 * - pagination cuts the source into page token ranges with printable
 *   advances (icons 7);
 * - each page range is then rewrapped from its raw tokens with real
 *   icon image widths and the -3 pixel offset. Only literal ';'
 *   forces a newline in either domain; implicit printable wraps never
 *   leak into draw. `advance` is the draw/logical advance, `drawX` the
 *   pixel pen, `printableAdvance` the pagination width. Without icons
 *   both domains agree.
 */
export function layoutText(rawText, opts = {}) {
  if (typeof rawText !== 'string') throw new TypeError('text: rawText must be a string');
  const {
    font = null,
    width = DIALOGUE_WIDTH,
    maxLines = DIALOGUE_MAX_LINES,
    lineHeight = LINE_HEIGHT,
    defaultColor = DEFAULT_COLOR,
    align = 'left',
    iconAdvance = null,
    iconWidths = null,
    iconPrintableWidth = null,
    iconPrintableWidths = null,
    iconDrawWidth = null,
    iconDrawWidths = null,
    icons = undefined,
    iconsEnabled = undefined,
    packId = 1,
    mapId = null,
    textId = null,
    mode = 0,
    profileId = undefined,
    face = null,
    closeup = null,
  } = opts;
  if (!Number.isInteger(width) || width < 1) throw new RangeError('text: width must be >= 1');
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError('text: maxLines must be >= 1');
  if (!Number.isInteger(lineHeight) || lineHeight < 1) throw new RangeError('text: lineHeight must be >= 1');
  if (align !== 'left' && align !== 'center') throw new RangeError("text: align must be 'left' or 'center'");
  const explicitIcons = icons ?? iconsEnabled;
  if (explicitIcons !== undefined && typeof explicitIcons !== 'boolean') {
    throw new TypeError('text: icons must be a boolean');
  }
  const allowIcons = explicitIcons ?? isDialogueIconsEnabled({
    packId, mapId, textId, mode, profileId, face, closeup,
  });
  const drawProvider = iconAdvance ?? iconWidths ?? iconDrawWidth ?? iconDrawWidths ?? null;
  const printableProvider = iconPrintableWidth ?? iconPrintableWidths ?? null;
  // S09-V02: the B164-substituted MENU icon (pack 1 map 106 text 36, c/RPT1[1] 30x9) needs its real advance in the draw wrap test so it never crosses x 228; detect that one string (production ids, or the exact shipped text when ids are omitted).
  const isB164MenuIconLayout = packId === 1
    && ((mapId === 106 && textId === 36)
      || (mapId === null && textId === null && rawText === APPROVED_TUTORIAL_ICON_TEXT[1].source));

  const tokens = tokenizeRawText(rawText, {
    icons: allowIcons,
    packId,
    mapId,
    textId,
  });
  // The laid-out source is the corrected (served) string, whose token
  // offsets item rawIndex and page rawStart/rawEnd already use. The
  // pack-1 typewriter scans this text, so expose it here and use its
  // length for the terminal page range below.
  const servedText = servedDialogueText(rawText, { packId, mapId, textId });

  // Phase 1: printable pagination — token-index cuts per page.
  const cuts = printableCuts(tokens, {
    font, width, maxLines,
    advanceOf: (t) => printableAdvanceOf(t, font, printableProvider),
  });
  const ranges = [];
  for (let i = 0; i + 1 < cuts.length; i++) ranges.push([cuts[i], cuts[i + 1]]);
  if (ranges.length === 0) ranges.push([0, 0]);

  // Phase 2: rewrapped draw layout per page range with real icon
  // metrics + dual pen. Only literal ';' forces a newline here.
  const pages = ranges.map(([start, end], pageIndex) => {
    let entryColor = defaultColor;
    for (let k = 0; k < start; k++) {
      const tk = tokens[k];
      if (tk.type === 'color') entryColor = tk.color;
    }
    const drawn = layoutDrawSlice(tokens, start, end, {
      font,
      width,
      defaultColor: entryColor,
      drawProvider,
      isLastPage: pageIndex === ranges.length - 1,
      isB164MenuIconLayout,
    });
    if (align === 'center') {
      for (const line of drawn) {
        const off = centerLineOffset(line.width, width);
        if (off !== 0) {
          for (const it of line.items) {
            it.x += off;
            it.drawX += off;
          }
        }
      }
    }
    const placed = drawn.map((line, li) => Object.freeze({
      width: line.width,
      occupied: line.occupied,
      hardBreak: line.hardBreak === true,
      separator: typeof line.separator === 'string' ? line.separator : '',
      items: Object.freeze(line.items.map((it) => Object.freeze({ ...it, y: li * lineHeight }))),
      lineIndex: li,
      pageIndex,
    }));
    return Object.freeze({ pageIndex, lines: Object.freeze(placed),
      // Source-string offsets, in the same UTF-16 units as token.rawIndex.
      // Include invisible controls/newlines; item counts cannot represent
      // the native textbox's remaining raw-input range.
      rawStart: tokens[start]?.rawIndex ?? servedText.length,
      rawEnd: tokens[end]?.rawIndex ?? servedText.length,
    });
  });

  return Object.freeze({ rawText, sourceText: servedText, width, maxLines, lineHeight, pages: Object.freeze(pages) });
}

// Printable pagination: token-index cuts, one per page start plus the
// end. Only literal ';' forces a newline; wraps use the extent rule.
// A trailing empty line from a final ';' (or empty input) opens its own
// trailing empty range so no explicit line is ever lost.
function printableCuts(tokens, { font, width, maxLines, advanceOf }) {
  const cuts = [0];
  let pen = 0;
  let hasDrawable = false;
  let lineCount = 0;

  // Cuts are recorded AFTER consuming the newline / skipped spaces so a
  // page break never bleeds a ';' into the next page's range.
  function noteCommit() {
    lineCount += 1;
    pen = 0;
    hasDrawable = false;
    if (lineCount >= maxLines) {
      cuts.push(t);
      lineCount = 0;
    }
  }

  let t = 0;
  while (t < tokens.length) {
    const tok = tokens[t];
    if (tok.type === 'color') {
      t += 1;
      continue;
    }
    if (tok.type === 'newline') {
      t += 1;
      while (t < tokens.length && tokens[t].type === 'glyph' && tokens[t].char === ' ') t += 1;
      noteCommit();
      continue;
    }
    if (!hasDrawable && tok.type === 'glyph' && tok.char === ' ') {
      t += 1;
      continue;
    }
    const adv = advanceOf(tok);
    const ext = extentOfToken(tok, font);
    if (pen + ext > width && hasDrawable) {
      noteCommit();
      while (t < tokens.length && tokens[t].type === 'glyph' && tokens[t].char === ' ') t += 1;
      continue;
    }
    pen += adv;
    hasDrawable = true;
    t += 1;
  }
  if (hasDrawable) noteCommit();
  if (cuts[cuts.length - 1] !== tokens.length) {
    cuts.push(tokens.length);
  }
  return cuts;
}

// Draw layout of one page token slice [start, end).
// Dual pen: L logical, P pixel; icons draw at P-3, L += W, P = drawX + W.
// Only literal ';' forces a newline; implicit printable wraps stay behind.
function layoutDrawSlice(tokens, start, end, { font, width, defaultColor, drawProvider, isLastPage, isB164MenuIconLayout }) {
  const lines = [];
  let items = [];
  let L = 0;
  let P = 0;
  let color = defaultColor;

  // S06-02 (r36 S06): record whether the break after this line was a
  // literal ';' (hard) or an implicit wrap (soft), so the pack-1
  // #dialogue-live mirror can join soft wraps with no added space
  // (EventMgr_drawText 0x370fc -> HF_DrawTextAnchorH3 draws raw bytes
  // with no added characters) while a hard break becomes one space.
  // Packs 2-6 ignore the flag and keep the port's ' ' join.
  //
  // S06-02 (r35 S07 round 3): also retain the source-boundary text between
  // lines (`separator` on each line after the first). HF_DrawTextAnchorH3
  // consumes a literal 0x20 at a line start without ink (0x47df8..) and a
  // width wrap (0x47e14 -> 0x48318) inserts no character, while ';' is a
  // hard break and a-i draw pictures; the mirror must still show each
  // revealed source space, omit icons/controls, and map each revealed ';'
  // to one space. `pending` accumulates exactly that mirror text for
  // skipped tokens since the last placed item; the next line's first
  // placed item adopts it as its `separator`. Empty `;;` lines merge
  // into the next non-empty line so the revealed total stays exact.
  let pending = '';
  let currentSeparator = '';
  function commit(hardBreak = false) {
    lines.push({ items, width: L, occupied: items.length === 0 ? 0 : L - 1, hardBreak, separator: currentSeparator });
    items = [];
    L = 0;
    P = 0;
    currentSeparator = '';
  }

  const hasDrawable = () => items.length > 0;

  let t = start;
  while (t < end) {
    const tok = tokens[t];
    if (tok.type === 'color') {
      color = tok.color;
      t += 1;
      continue;
    }
    if (tok.type === 'newline') {
      pending += ' ';
      commit(true);
      t += 1;
      while (t < end && tokens[t].type === 'glyph' && tokens[t].char === ' ') { pending += ' '; t += 1; }
      continue;
    }
    if (tok.type === 'glyph' && tok.char === ' ' && !hasDrawable()) {
      pending += ' ';
      t += 1;
      continue;
    }
    const drawAdv = drawAdvanceOf(tok, font, drawProvider);
    // S09-V02: the substituted MENU icon uses its real 30px advance in the wrap test so it wraps to the next line instead of overhanging x 229..233; every other icon keeps the native 6px extent.
    const ext = (isB164MenuIconLayout === true && tok.type === 'icon' && tok.index === 1) ? drawAdv : extentOfToken(tok, font);
    const printableAdv = printableAdvanceOf(tok, font, null);
    if (L + ext > width && hasDrawable()) {
      commit();
      if (tok.type === 'glyph' && tok.char === ' ') {
        pending += ' ';
        t += 1;
        continue;
      }
    }
    if (items.length === 0) {
      // First placed item of this line adopts the skipped source text
      // since the previous line. The page's first line discards page
      // leading skips so its mirror still starts at its first glyph.
      currentSeparator = lines.length === 0 ? '' : pending;
      pending = '';
    }
    if (tok.type === 'icon') {
      const drawX = P - ICON_PIXEL_OFFSET;
      items.push({
        kind: 'icon', iconIndex: tok.index, letter: tok.letter,
        x: L, drawX, advance: drawAdv, printableAdvance: printableAdv,
        extent: ext, color, rawIndex: tok.rawIndex,
      });
      L += drawAdv;
      P = drawX + drawAdv;
    } else {
      items.push({
        kind: 'glyph', char: tok.char,
        x: L, drawX: P, advance: drawAdv, printableAdvance: printableAdv,
        extent: ext, color, rawIndex: tok.rawIndex,
      });
      L += drawAdv;
      P += drawAdv;
    }
    t += 1;
  }
  if (hasDrawable()) {
    commit();
  }
  return lines;
}

/** Draw one laid-out page via font + optional icon callback. */
export function drawLaidOutPage(ctx, font, page, originX, originY, opts = {}) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('text: ctx must be a Canvas2D context');
  if (!page || !Array.isArray(page.lines)) throw new TypeError('text: page.lines required');
  if (!Number.isInteger(originX) || !Number.isInteger(originY)) throw new TypeError('text: origin must be integers');
  const { defaultColor = DEFAULT_COLOR, colorOverride = null, lineHeight = LINE_HEIGHT, drawIcon = null } = opts;
  let drawn = 0;
  let icons = 0;
  for (const line of page.lines) {
    for (const it of line.items) {
      const color = colorOverride ?? it.color ?? defaultColor;
      const px = it.drawX ?? it.x;
      const py = originY + (it.y ?? 0);
      if (it.kind === 'icon') {
        icons += 1;
        if (typeof drawIcon === 'function') {
          drawIcon(ctx, it.iconIndex, originX + px, py, color);
        } else if (font && typeof font.drawFallbackBox === 'function') {
          font.drawFallbackBox(ctx, originX + px, py, it.advance, 11, color);
        }
        continue;
      }
      if (font && typeof font.drawGlyph === 'function') {
        font.drawGlyph(ctx, it.char, originX + px, py, color);
      }
      drawn += 1;
    }
  }
  void lineHeight;
  return Object.freeze({ drawn, icons });
}

/**
 * Bounded FIFO memo for pure text-layout results (PH-08 perf: dialogue is
 * re-laid-out every frame while its inputs never change). Keys are caller
 * built strings over (text, width, font state); values are opaque layout
 * results. Re-setting a key refreshes its recency; when full the oldest key
 * is evicted (eviction only recomputes, never wrong). Not shared across font states:
 * the caller includes its font revision in the key and calls clear() (or
 * drops the cache) when the face changes.
 */
export function createLayoutCache(maxEntries = 16) {
  if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new RangeError('text: maxEntries must be >= 1');
  const map = new Map();
  return {
    get(key) {
      return map.has(key) ? map.get(key) : undefined;
    },
    set(key, value) {
      if (map.has(key)) {
        map.delete(key);
      } else if (map.size >= maxEntries) {
        const oldest = map.keys().next();
        if (!oldest.done) map.delete(oldest.value);
      }
      map.set(key, value);
      return value;
    },
    clear() {
      map.clear();
    },
    get size() {
      return map.size;
    },
  };
}
