// SWEEP-RULE: the pack-1 #dialogue-live mirror carries only the in-frame
// text. The native popup close path EventMgr_KeyPressed 0x379b4..0x379cc ->
// EventMgr_closeEvtPopup 0x354dc (three strb, bx lr) and the native
// textbox path EventMgr_keyPressedInTextBox 0x35450 draw no close
// instruction and no page counter, and the ELF strings carry neither
// "닫으세요" nor "대사". Packs 2-6 keep the port's full sentences.
// The room-idle branch is silent in pack 1 for the same reason:
// GameFrame_Render 0x3dad4 calls only MainFrame_isTouchState,
// GameFrame_checkTouchPoint 0x3c700, drawMap, GameFrame_drawGameOutUI
// 0x3c4fc (DM_FillRectRGB / MI_DrawImageFB only),
// GameFrame_drawGameBotUI 0x3da8c (drawGameLBack / drawGameRBack) and
// GameFrame_drawTimer, with no HF_* text call; the room name is drawn
// only by Map_drawMapTitle 0x4f65c while its title counter runs.
// Packs 2-6 keep the port's "탐색 중" idle sentence.
// This test executes the ACTUAL production syncChrome body extracted from
// src/app.js (never re-typed) in a vm sandbox with controlled host
// globals, drives the popup and dialogue branches, and reads the live
// element for pack 1 and pack 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { isRoomIdle } from '../src/game/player-actions.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function unwrap(node) {
  return node?.type === 'ExportNamedDeclaration' ? node.declaration : node;
}
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}
const appFns = (() => {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (map.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      map.set(node.id.name, node);
    }
  }
  return { map };
})();

const NOW = 1700000000000;
function fakeButton() {
  return { hidden: false, disabled: false, tabIndex: 0, textContent: '', setAttribute() {} };
}

function fixture({ packId, wait, popupModel = null } = {}) {
  const liveEl = { textContent: '' };
  const mocks = {
    liveEl,
    titleBtn: fakeButton(), startBtn: fakeButton(), newcycleBtn: fakeButton(),
    nextBtn: fakeButton(), soundBtn: fakeButton(), fullBtn: fakeButton(),
    pauseBtn: fakeButton(), bagBtn: fakeButton(), charsBtn: fakeButton(),
    keywordsBtn: fakeButton(), quicksaveBtn: fakeButton(), minimapBtn: fakeButton(),
    screen: 'game', halt: null, paused: false, INSPECT: false,
    GAME_PACK: { id: packId }, catalogs: { anything: true }, titleMenu: null,
    session: { gamePack: { id: packId } },
    KEYWORD_HEADING: '키워드',
    gameTouchClock: () => NOW,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    lastSnap: { error: null, wait, queue: [], mapId: 17, effectSprite: null },
    maps: new Map([[17, { floor: '2F', name: '테스트 방' }]]),
    isRoomIdle,
    pageIndex: 0, revealShown: 9999,
    // Host-owned chrome owners outside syncChrome's popup/dialogue branches.
    syncPanels() {}, canStartNewCycle: () => false,
    currentProfileSafe: () => null,
    safePopupModel: () => popupModel,
    dialogueLayout: () => ({ unit: 0 }),
    pagesForDialogue: () => ['첫 페이지 대사', '두 번째 페이지 대사'],
    laidOutPageText: (s) => s, slicePageForReveal: (s) => s,
  };
  const definitions = new Map();
  const collect = (node) => {
    walk(node, (child) => {
      if (child.type !== 'CallExpression' || child.callee?.type !== 'Identifier') return;
      const name = child.callee.name;
      if (Object.hasOwn(mocks, name) || definitions.has(name) || !appFns.map.has(name)) return;
      const fn = appFns.map.get(name);
      definitions.set(name, fn);
      collect(fn);
    });
  };
  for (const name of ['syncChrome', 'mapTitleText']) {
    const fn = appFns.map.get(name);
    assert.ok(fn, `missing actual source ${name}`);
    definitions.set(name, fn);
    collect(fn);
  }
  const context = vm.createContext(mocks);
  const defs = [...definitions].map(([, fn]) => appSource.slice(fn.start, fn.end)).join('\n');
  vm.runInContext(defs, context);
  vm.runInContext('syncChrome()', context);
  return liveEl.textContent;
}

test('pack 1 popup mirror carries only the in-frame heading and subject', () => {
  const text = fixture({ packId: 1, wait: 'popup', popupModel: { heading: '아이템 입수', subject: '커터칼' } });
  assert.equal(text, '아이템 입수: 커터칼');
  assert.ok(!text.includes('닫으세요'), 'no close instruction in pack 1');
});

test('pack 1 model-less popup mirror is silent', () => {
  assert.equal(fixture({ packId: 1, wait: 'popup', popupModel: null }), '');
});

test('pack 1 dialogue mirror carries only the laid-out page text', () => {
  const text = fixture({ packId: 1, wait: 'dialogue' });
  assert.equal(text, '첫 페이지 대사');
  assert.ok(!text.startsWith('대사 '), 'no page counter in pack 1');
});

test('pack 2 keeps the full popup sentence and page counter', () => {
  assert.equal(
    fixture({ packId: 2, wait: 'popup', popupModel: { heading: '아이템 입수', subject: '커터칼' } }),
    '아이템 입수: 커터칼. 터치나 Enter 키로 닫으세요.',
  );
  assert.equal(fixture({ packId: 2, wait: 'dialogue' }), '대사 1/2: 첫 페이지 대사');
});

test('pack 1 room idle writes nothing to #dialogue-live', () => {
  // GameFrame_Render 0x3dad4 has no HF_* text call at room idle.
  assert.equal(fixture({ packId: 1, wait: null }), '');
});

test('pack 2 keeps the room-idle sentence', () => {
  assert.equal(
    fixture({ packId: 2, wait: null }),
    '탐색 중: 2F 테스트 방. 핫스팟을 터치하거나 방향키로 조사하세요.',
  );
});
