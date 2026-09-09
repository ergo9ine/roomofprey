/** Declarative legal route records (SCENARIOS owner, tracked).
 *
 * Hand-copied from the untracked analysis handoff
 * `.analysis/opencode/first-minigame-legal-route.json` (102 fresh-start
 * model steps, themselves proven by `first-chapter-fixed-replay.json`
 * and `map1-route-complete.json`) plus `headless-route-guide.md`.
 * World points below are the guide's original room-0 interior points
 * (door 75,100; box 175,146), chosen inside the actual native rects;
 * JSON edge-ish variants are not used for clicks. Event IDs are
 * observer/assertion identities, never DOM dispatch commands.
 *
 * This file lets the kit run without untracked .analysis guides. If the
 * handoff JSON changes, this file must be re-derived by hand; never
 * import the JSON as a save or flag source at runtime.
 */

/** Item type id -> acquired row name (RDI0). Extended for the full first chapter. */
export const ITEM_NAMES = Object.freeze({
  0: '핀',
  1: '라이터',
  2: '초',
  3: '녹은 초',
  4: '쪽지',
  5: '장갑',
  // Approved ROP1-B335 (S11-R30-03): the catalog serves the spaced standard.
  6: '초 바른 장갑',
  7: '이 빠진 톱',
  8: '유리 열쇠',
  9: '치약',
  10: '칫솔',
  11: '치약 바른 칫솔',
  12: '스패너',
  13: '커터칼',
  14: '상자',
  15: '쇠막대',
  // Approved ROP1-B335 (S11-R30-03): the catalog serves the spaced standard.
  16: '빈 상자',
  17: '안테나',
  18: '열쇠',
  19: '짧은 쇠기둥',
  20: '가는 쇠기둥',
  21: '쇠기둥1',
  22: '쇠기둥2',
  23: '긴 쇠기둥',
  24: '녹슨 열쇠',
  25: '열쇠',
  26: '벽조각',
  27: '철제 자',
  28: '흰 열쇠',
  29: '망치',
  30: '헤어 드라이어',
  31: '연장선',
  32: '연결된 드라이어',
  33: '거울조각',
  34: '열쇠',
  35: '종이조각',
  36: '프레임 블록',
  37: '아이의 사진',
  38: '열쇠',
  39: '손전등',
  40: '건전지',
  41: '손전등',
  42: '흉기',
  43: '슬레이트판',
  44: '의자',
  45: '금속장대',
  46: '갈고리',
  // Approved ROP1-B372 (S20-V05): the catalog serves '비닐 뭉치'.
  47: '비닐 뭉치',
  48: '비닐',
  // Approved ROP1-B318 (S20-04): the catalog serves '리모컨'.
  49: '리모컨',
  50: '리모컨',
  51: '열쇠',
  52: '드라이버',
  53: '드라이버',
  54: '박스',
  55: '느슨한 칩',
  56: '칩',
  57: '낡은 의자',
  58: '칩',
  59: '칩',
  60: '칩',
  61: '칩',
  62: '칩',
  63: '칩',
  64: '칩',
  65: '칩',
  66: '칩',
  67: '칩',
  68: '칩',
  69: '갈색 열쇠',
  70: '작은 열쇠',
});

/** Character RDI5 row -> { name, profile } (RDI4). */
export const CHARACTERS = Object.freeze({
  0: Object.freeze({ name: '김주환', profile: 1 }),
  2: Object.freeze({ name: '임선호', profile: 2 }),
  14: Object.freeze({ name: '여승아', profile: 5 }),
  20: Object.freeze({ name: '허강민', profile: 7 }),
  24: Object.freeze({ name: '하무열', profile: 8 }),
});

/** Map 0 transfer chain: door registrations through pin unlock to map1. */
export const MAP0_TRANSFER_CHAIN = Object.freeze([
  Object.freeze({
    step: 'door-register',
    mapId: 0,
    world: Object.freeze({ x: 75, y: 100 }),
    eventId: 2,
    expect: Object.freeze({
      afterMapId: 0,
      events: Object.freeze({ 2: 1 }),
      chars: Object.freeze([0, 2, 6, 8, 13, 15, 19]),
      keywords: Object.freeze([3, 4]),
    }),
  }),
  Object.freeze({
    step: 'box-cutter',
    mapId: 0,
    world: Object.freeze({ x: 175, y: 146 }),
    eventId: 13,
    expect: Object.freeze({
      afterMapId: 0,
      items: Object.freeze([13]),
      keywords: Object.freeze([6]),
    }),
  }),
  Object.freeze({
    step: 'cutter-on-box',
    mapId: 0,
    world: Object.freeze({ x: 175, y: 146 }),
    eventId: 13,
    useItem: 13,
    expect: Object.freeze({
      afterMapId: 0,
      events: Object.freeze({ 3: 1 }),
      items: Object.freeze([0]),
      consumed: Object.freeze([13]),
      chars: Object.freeze([9]),
      keywords: Object.freeze([5]),
    }),
  }),
  Object.freeze({
    step: 'pin-tutorial-failure',
    mapId: 0,
    world: Object.freeze({ x: 75, y: 100 }),
    eventId: 2,
    useItem: 0,
    expect: Object.freeze({
      afterMapId: 0,
      events: Object.freeze({ 4: 0 }),
      items: Object.freeze([0]),
      doorState: 0,
      keywords: Object.freeze([7]),
    }),
  }),
  Object.freeze({
    step: 'pin-plus-kimjoohwan',
    mapId: 0,
    world: Object.freeze({ x: 75, y: 100 }),
    eventId: 2,
    useItem: 0,
    charRow: 0,
    expect: Object.freeze({
      afterMapId: 0,
      events: Object.freeze({ 4: 1 }),
      consumed: Object.freeze([0]),
      useTuple: Object.freeze([0, 0, 1]),
      doorState: 1,
    }),
  }),
  Object.freeze({
    step: 'door-to-map1',
    mapId: 0,
    world: Object.freeze({ x: 75, y: 100 }),
    eventId: 2,
    expect: Object.freeze({ afterMapId: 1 }),
  }),
]);

/** Map 1 combine chain: acquisitions through sawed door to map2. */
export const MAP1_COMBINE_CHAIN = Object.freeze([
  Object.freeze({
    step: 'bin-lighter', mapId: 1,
    world: Object.freeze({ x: 63.8, y: 175.6 }), eventId: 6,
    expect: Object.freeze({ afterMapId: 1, events: Object.freeze({ 7: 1 }), items: Object.freeze([1]) }),
  }),
  Object.freeze({
    step: 'drawer-candle', mapId: 1,
    world: Object.freeze({ x: 182.8, y: 144.6 }), eventId: 17,
    expect: Object.freeze({
      afterMapId: 1, events: Object.freeze({ 8: 1 }),
      items: Object.freeze([1, 2]), keywords: Object.freeze([9]),
    }),
  }),
  Object.freeze({
    step: 'shelf-glove', mapId: 1,
    world: Object.freeze({ x: 171.4, y: 90.7 }), eventId: 13,
    expect: Object.freeze({
      afterMapId: 1, events: Object.freeze({ 9: 1 }),
      items: Object.freeze([1, 2, 5]),
    }),
  }),
  Object.freeze({
    step: 'combine-lighter-candle', mapId: 1, combine: Object.freeze([1, 2]),
    expect: Object.freeze({ afterMapId: 1, items: Object.freeze([5, 3]) }),
  }),
  Object.freeze({
    step: 'combine-melted-glove', mapId: 1, combine: Object.freeze([3, 5]),
    expect: Object.freeze({ afterMapId: 1, items: Object.freeze([6]) }),
  }),
  Object.freeze({
    step: 'kimjoohwan-glove-on-weight', mapId: 1,
    world: Object.freeze({ x: 114.5, y: 94.6 }), eventId: 9,
    useItem: 6, charRow: 0,
    expect: Object.freeze({
      afterMapId: 1, events: Object.freeze({ 10: 1 }),
      items: Object.freeze([7]), consumed: Object.freeze([6]),
    }),
  }),
  Object.freeze({
    step: 'saw-on-door', mapId: 1,
    world: Object.freeze({ x: 74.0, y: 50.0 }), eventId: 3,
    useItem: 7,
    expect: Object.freeze({
      afterMapId: 1, events: Object.freeze({ 11: 1 }),
      items: Object.freeze([]), consumed: Object.freeze([7]),
    }),
  }),
  Object.freeze({
    step: 'door-to-map2', mapId: 1,
    world: Object.freeze({ x: 74.0, y: 50.0 }), eventId: 3,
    expect: Object.freeze({ afterMapId: 2 }),
  }),
]);
