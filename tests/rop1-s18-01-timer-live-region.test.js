// S18-01: the native gas countdown reaches the player only as picture digits.
//
// Native rule (GameFrame_drawTimer 0x3d240, size 1176): the countdown is
// drawn by eight DM_DrawImageClip calls (0x340fc) cropping 9 px cells of
// i/_IMG_TN at y=6 as MM:SS.CC (divisors 3600000/60000/1000/10 at
// 0x3d2ac..0x3d384, hundredths truncated). No HF_DrawText or string is
// produced, and the Android host (classes.dex) has no accessibility or
// speech output at all. The port must therefore never write a running clock
// into the polite live region #dialogue-live. At room idle the region is
// empty in pack 1 altogether (GameFrame_Render 0x3dad4 has no HF_* text
// call; only Map_drawMapTitle 0x4f65c draws the room name while its title
// counter runs), so while the gas timer is armed the region is empty too.
// This test executes the ACTUAL production
// syncChrome/timerStatusText/mapTitleText bodies extracted from src/app.js
// (never re-typed) in a vm sandbox with controlled host globals, arms the
// timer, and reads the live element.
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

function fixture({ armed = true, remainingMs = 569000 } = {}) {
  const liveEl = { textContent: '' };
  const mocks = {
    liveEl,
    titleBtn: fakeButton(), startBtn: fakeButton(), newcycleBtn: fakeButton(),
    nextBtn: fakeButton(), soundBtn: fakeButton(), fullBtn: fakeButton(),
    pauseBtn: fakeButton(), bagBtn: fakeButton(), charsBtn: fakeButton(),
    keywordsBtn: fakeButton(), quicksaveBtn: fakeButton(), minimapBtn: fakeButton(),
    screen: 'game', halt: null, paused: false, INSPECT: false,
    GAME_PACK: { id: 1 }, catalogs: null, titleMenu: null,
    session: { gamePack: { id: 1 } },
    gameTouchClock: () => NOW,
    timerRun: armed
      ? { running: true, endsAt: NOW + remainingMs, remainingMs, minutes: 10 }
      : { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    lastSnap: { error: null, wait: null, queue: [], mapId: 17 },
    maps: new Map([[17, { floor: '2F', name: '테스트 방' }]]),
    isRoomIdle,
    // Host-owned chrome owners outside syncChrome's idle branch: inert here.
    syncPanels() {}, safePopupModel: () => null, canStartNewCycle: () => false,
    currentProfileSafe: () => null, dialogueLayout: () => null,
    pagesForDialogue: () => [], pageIndex: 0,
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
  for (const name of ['syncChrome', 'timerStatusText', 'mapTitleText']) {
    const fn = appFns.map.get(name);
    assert.ok(fn, `missing actual source ${name}`);
    definitions.set(name, fn);
    collect(fn);
  }
  const context = vm.createContext(mocks);
  const defs = [...definitions].map(([, fn]) => appSource.slice(fn.start, fn.end)).join('\n');
  vm.runInContext(defs, context);
  return { context, liveEl };
}

const ROOM_IDLE = '';

test('armed gas timer never writes the countdown into the live region', () => {
  const { context, liveEl } = fixture({ armed: true, remainingMs: 569000 });
  // Non-vacuous: the countdown really is armed and formattable.
  assert.equal(vm.runInContext('timerStatusText()', context), '남은 시간 9:29', 'timer armed: formatted countdown exists');
  vm.runInContext('syncChrome()', context);
  assert.equal(liveEl.textContent, ROOM_IDLE, 'idle live region is silent while armed');
  assert.ok(!liveEl.textContent.includes('남은 시간'), 'no per-second countdown announcement');
});

test('armed and disarmed runs publish the same live-region text', () => {
  const armed = fixture({ armed: true, remainingMs: 569000 });
  vm.runInContext('syncChrome()', armed.context);
  const disarmed = fixture({ armed: false });
  vm.runInContext('syncChrome()', disarmed.context);
  assert.equal(armed.liveEl.textContent, disarmed.liveEl.textContent, 'region text equals the no-timer text');
  assert.equal(armed.liveEl.textContent, ROOM_IDLE);
});
