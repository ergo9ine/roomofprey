/** S12-R4-02: Collection and every notebook child omit the shared HF pen written by the native renderer.
 *
 * Native rules in libroomofprey2.arm32:
 *  - Collection_Render @0x744c0:
 *    0x7462c loads literal 0x4c4c4c (#4c4c4c) for unselected row.
 *    0x74644 changes to white (#ffffff) only for selected row.
 *    0x74678-0x7467c calls HF_SetColor. Cursor 0 leaves row 2 unselected (0x4c4c4c).
 *  - CharMenu_drawBg @0x2f874:
 *    0x2f99c loads 0x888888 and 0x2f9a8 calls HF_SetColor. With roster [0,1] and sel 0, row 1 leaves #888888.
 *  - KeywordMenu_Render @0x5a830:
 *    0x5a8b4 sets 0xfdff9a (#fdff9a) for the final achievement header after drawBg, leaving yellow globally.
 *  - EndMenu_drawBg @0x73624:
 *    0x738d8 sets 0x959595 (#959595) before the outline/subject text.
 *  - CharInfoMenu_drawBg @0x2ee84:
 *    0x2f030 loads white and 0x2f034 calls HF_SetColor. KeywordMenu_drawTitle does not set color. Leaves #ffffff.
 *  - CharDscMenu_drawText @0x2e90c:
 *    0x2e960 calls KeywordMenu_drawTitle before HF_SetColor(0xffffff) at 0x2e968. Title inherits active pen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describeRoP2CollectionDraw, paintRoP2CollectionPlan } from '../src/render/rop2/collection.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S12-R4-02: ELF pins Collection and child view HF_SetColor writes and literals', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // Collection_Render @0x7462c loads literal 0x4c4c4c @0x7490c
  assert.equal(u32(0x7490c), 0x4c4c4c, '0x7490c: literal 0x4c4c4c');
  assert.equal(blTarget(0x7467c), 0x52c50, '0x7467c: bl HF_SetColor');

  // CharMenu_drawBg literal @0x2fab0 is 0x888888
  assert.equal(u32(0x2fab0), 0x888888, '0x2fab0: literal 0x888888');
  assert.equal(blTarget(0x2f9a8), 0x52c50, '0x2f9a8: bl HF_SetColor');

  // KeywordMenu_Render @0x5a8b4: mov r0, #0xfe0000; sub r0, r0, #0x66 -> 0xfdff9a
  assert.equal(u32(0x5a8b4), 0xe3a008fe, '0x5a8b4: mov r0, #0xfe0000');
  assert.equal(u32(0x5a8b8), 0xe2400066, '0x5a8b8: sub r0, r0, #0x66');
  assert.equal(blTarget(0x5a8bc), 0x52c50, '0x5a8bc: bl HF_SetColor');

  // EndMenu_drawBg literal @0x73940 is 0x959595
  assert.equal(u32(0x73940), 0x959595, '0x73940: literal 0x959595');
  assert.equal(blTarget(0x738dc), 0x52c50, '0x738dc: bl HF_SetColor');

  // CharInfoMenu_drawBg @0x2f030: mvn r0, #0xff000000 (0xffffff)
  assert.equal(u32(0x2f030), 0xe3e004ff, '0x2f030: mvn r0, #0xff000000');
  assert.equal(blTarget(0x2f034), 0x52c50, '0x2f034: bl HF_SetColor');

  // CharDscMenu_drawText @0x2e960 bl KeywordMenu_drawTitle before HF_SetColor(0xffffff)
  assert.equal(blTarget(0x2e960), 0x594e8, '0x2e960: bl KeywordMenu_drawTitle');
  assert.equal(u32(0x2e964), 0xe3e004ff, '0x2e964: mvn r0, #0xff000000');
  assert.equal(blTarget(0x2e968), 0x52c50, '0x2e968: bl HF_SetColor');
});

test('S12-R4-02: paintRoP2CollectionPlan publishes final native HF pen across all Collection views', () => {
  const ctx = {
    fillRect() {}, fillText() {}, save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, clip() {}, translate() {}, scale() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };

  // 1. Hub with cursor 0: row 2 is unselected -> #4c4c4c
  const planHub0 = describeRoP2CollectionDraw({
    view: 'main',
    heading: '컬렉션',
    rows: ['등장인물', '키워드', '엔딩'],
    sel: 0,
    percent: 0,
  });
  const auditHub0 = paintRoP2CollectionPlan(ctx, planHub0);
  assert.equal(auditHub0.pen, '#4c4c4c', 'hub cursor 0 leaves #4c4c4c');

  // 2. Hub with cursor 2: row 2 is selected -> #ffffff
  const planHub2 = describeRoP2CollectionDraw({
    view: 'main',
    heading: '컬렉션',
    rows: ['등장인물', '키워드', '엔딩'],
    sel: 2,
    percent: 0,
  });
  const auditHub2 = paintRoP2CollectionPlan(ctx, planHub2);
  assert.equal(auditHub2.pen, '#ffffff', 'hub cursor 2 leaves #ffffff');

  // 3. Char view with 2 rows and cursor 0: last row (1) is unselected -> #888888
  const planChar = describeRoP2CollectionDraw({
    view: 'char',
    heading: '등장인물',
    openTotal: 2,
    cells: [{ name: '하태성', job: '경찰' }, { name: '서재호', job: '신문기자' }],
    sel: 0,
  });
  const auditChar = paintRoP2CollectionPlan(ctx, planChar);
  assert.equal(auditChar.pen, '#888888', 'char list with cursor 0 leaves #888888');

  // 4. Keyword view: final header text leaves #fdff9a
  const content = {
    keywords: [{ id: 0, category: 0, subject: '강성중' }],
    keywordById: new Map([[0, { id: 0, category: 0, subject: '강성중', roomIdx: 0 }]]),
    textBanks: {
      't/T_GM': { entries: { 25: '단서', 32: '?', 33: '?' } },
      't/T_MAINM': { entries: { 19: '미입수 키워드' } },
    },
  };
  const planKeyword = describeRoP2CollectionDraw({
    view: 'keyword',
    heading: '키워드',
    openTotal: 1,
    cat: 0,
    sel: 0,
    content,
    kwSwitch: () => 3,
    kwAccess: () => 1,
  });
  const auditKeyword = paintRoP2CollectionPlan(ctx, planKeyword);
  assert.equal(auditKeyword.pen, '#fdff9a', 'keyword list leaves #fdff9a');

  // 5. Endmenu view: EndMenu_drawBg leaves #959595
  const planEnd = describeRoP2CollectionDraw({
    view: 'endmenu',
    heading: '엔딩',
    cells: Array.from({ length: 30 }, (_, i) => ({ open: false, title: `엔딩 ${i + 1}`, subject: '' })),
    sel: 0,
    openTotal: 0,
  });
  const auditEnd = paintRoP2CollectionPlan(ctx, planEnd);
  assert.equal(auditEnd.pen, '#959595', 'endmenu leaves #959595');

  // 6. Profile view: CharInfoMenu_drawBg leaves #ffffff
  const profileContent = {
    profiles: [{ id: 0, char: 0, subject: '신분' }],
    profileById: new Map([[0, { id: 0, char: 0, subject: '신분' }]]),
    charById: new Map([[0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }]]),
    textBanks: { 't/T_GM': { entries: { 30: '세', 31: 'cm', 33: '? ? ?' } } },
  };
  const planProfile = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    sel: 0,
    content: profileContent,
    profileSwitch: () => 1,
  });
  const auditProfile = paintRoP2CollectionPlan(ctx, planProfile);
  assert.equal(auditProfile.pen, '#ffffff', 'profile leaves #ffffff');

  // 7. Detail view: leaves #ffffff
  const planDetail = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'profile',
    listTotal: 1,
    detail: { number: 0, title: '01.신분', subject: '신분', body: '경찰관이다.', sw: 1 },
    page: 0,
    pages: 1,
  });
  const auditDetail = paintRoP2CollectionPlan(ctx, planDetail);
  assert.equal(auditDetail.pen, '#ffffff', 'detail leaves #ffffff');
});

test('S12-R4-02: collection hub propagates final pen to shared ctx.hfPen and profile detail inherits it', () => {
  const hfPen = { color: '#6e6e6e' };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, fillRect() {}, fillText() {}, drawImage() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };

  const content = {
    chars: [
      { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 },
      { id: 1, name: '서재호', job: '신문기자', age: 29, height: 175, sex: 0 },
    ],
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
      [1, { id: 1, name: '서재호', job: '신문기자', age: 29, height: 175, sex: 0 }],
    ]),
    profiles: [
      { id: 0, char: 0, subject: '신분', body: '경찰관이다.' },
    ],
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분', body: '경찰관이다.' }],
    ]),
    keywords: [
      { id: 0, category: 0, subject: '강성중', dsc: '강성중' },
    ],
    keywordById: new Map([
      [0, { id: 0, category: 0, subject: '강성중', dsc: '강성중' }],
    ]),
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `엔딩 ${id + 1}`, outline: `엔딩 ${id + 1}`, dsc: `설명 ${id + 1}` })),
    textBanks: {
      't/T_MAINM': { entries: { 13: '컬렉션', 16: '등장인물', 17: '키워드', 18: '엔딩', 19: '미입수 키워드', 20: '미확인 엔딩', 36: '저장했습니다.' } },
      't/T_GM': { entries: { 30: '세', 31: 'cm', 33: '? ? ?' } },
    },
  };

  const session = {
    game: {
      charListUp: [0, 1],
      keywordAccessStatus: [1, 0, 0, 0],
    },
    exportProfile: () => ({}),
    snapshot: () => ({}),
  };

  const hostCtx = {
    ctx,
    canvas,
    hfPen,
    content: () => content,
    session,
    assets: () => ({ banks: {}, sprites: {} }),
    publish() {},
  };

  const hub = createRoP2CollectionHubAdapter(hostCtx);
  hub.mount();

  // 1. Initial hub frame with cursor 0 updates shared hfPen.color to #4c4c4c
  hub.paint();
  assert.equal(hfPen.color, '#4c4c4c', 'hub frame updates shared hfPen to #4c4c4c');

  // 2. Open Characters view (move to cursor 1 -> CharMenu)
  hub.handleKey('down');
  assert.equal(hub.status().cursor, 1);
  hub.handleKey('OK'); // enters char list
  assert.equal(hub.status().view, 'char');
  hub.paint();
  assert.equal(hfPen.color, '#888888', 'char list frame updates shared hfPen to #888888');

  // 3. Fast entry to profile detail: char 0 -> profile 0 -> detail
  hub.handleKey('OK'); // enters profile grid
  assert.equal(hub.status().view, 'profile');
  hub.handleKey('OK'); // enters profile detail
  assert.equal(hub.status().view, 'detail');
  // First detail frame: num-title heading inherits incoming pen (#888888)
  const detailPaint = hub.paint();
  const titleText = detailPaint.texts.find((t) => t.kind === 'num-title');
  assert.ok(titleText, 'must have num-title');
  assert.equal(titleText.color, '#888888', 'num-title heading inherits incoming pen #888888');
  // At HEAD, after body text paints with #ffffff, hfPen becomes #ffffff
  assert.equal(hfPen.color, '#ffffff', 'profile detail leaves #ffffff after body text');
});

test('S12-R4-02: fast restart after Collection inherits #4c4c4c into ResReQ state 1', () => {
  const hfPen = { color: '#ffffff' };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, fillRect() {}, fillText() {}, drawImage() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };

  const content = {
    chars: [{ id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    charById: new Map([[0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }]]),
    profiles: [{ id: 0, char: 0, subject: '신분', body: '경찰관이다.' }],
    profileById: new Map([[0, { id: 0, char: 0, subject: '신분', body: '경찰관이다.' }]]),
    keywords: [{ id: 0, category: 0, subject: '강성중', dsc: '강성중' }],
    keywordById: new Map([[0, { id: 0, category: 0, subject: '강성중', dsc: '강성중' }]]),
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `엔딩 ${id + 1}`, outline: `엔딩 ${id + 1}`, dsc: `설명 ${id + 1}` })),
    textBanks: {
      't/T_MAINM': {
        entries: {
          0: '처음부터', 1: '이어하기', 2: '옵션', 3: '컬렉션',
          4: '새로 시작하시겠습니까?', 5: '예', 6: '아니오', 7: '게임을 재시작하시겠습니까?', 8: '기존의 세이브데이터는 지워집니다.',
          13: '컬렉션', 16: '등장인물', 17: '키워드', 18: '엔딩', 36: '저장했습니다.',
        },
      },
    },
  };

  const session = {
    game: { charListUp: [] },
    titleHasSave: () => true,
    titleConfirmInfo: () => ({}),
    titleActivate: () => true,
    titleOnPhase: () => {},
    exportProfile: () => ({}),
    snapshot: () => ({}),
  };

  const hostCtx = {
    ctx,
    canvas,
    hfPen,
    content: () => content,
    session,
    assets: () => ({ banks: {}, sprites: {} }),
    publish() {},
  };

  const title = createRoP2TitleAdapter(hostCtx);
  title.mount({ splash: false });

  // Advance title through logo/title to menu
  for (let i = 0; i < 6 && title.status().phase !== 'menu'; i += 1) title.handlePointer(120, 200);
  if (title.status().phase !== 'menu') title.tick(50);
  assert.equal(title.status().phase, 'menu');

  // Enter StartMenu (cursor 0: '게임시작')
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');

  // Mount Collection and paint it: leaves #4c4c4c in hfPen
  const hub = createRoP2CollectionHubAdapter(hostCtx);
  hub.mount();
  hub.paint(); // leaves #4c4c4c in hfPen
  assert.equal(hfPen.color, '#4c4c4c');
  hub.dismiss();

  // Now back in Title StartMenu. Select row 2 (Restart / 다시하기)
  // With save, default startSel is 1 (Continue), so one 'down' moves to 2 (Restart)
  title.handleKey('down');
  assert.equal(title.status().startSel, 2);
  title.handleKey('OK'); // opens restart confirm
  assert.equal(title.status().phase, 'confirm');

  // Fast keyboard restart: select Yes, confirm -> ResReQ
  title.handleKey('left'); // select Yes
  title.handleKey('OK'); // confirms Yes -> opens ResReQ state 0
  assert.equal(title.status().phase, 'resreq');
  title.handleKey('left'); // select Yes in ResReQ
  title.handleKey('OK'); // confirms Yes in ResReQ -> state 1 ('저장했습니다.')

  const titleStatus = title.status();
  assert.equal(titleStatus.phase, 'resreq');
  assert.equal(titleStatus.resreq?.penColor, '#4c4c4c', 'ResReQ state 1 must inherit #4c4c4c from Collection');
});
