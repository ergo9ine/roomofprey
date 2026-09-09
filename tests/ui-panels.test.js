/** Accessible panels: exact content models and state-changing callbacks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { insertItem } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  describeChoice,
  describeGameOver,
  describeInventory,
  describeKeywords,
  describeCharacters,
  describePopup,
  describePendingRequest,
  describeProfile,
  describeSaveSlots,
  describeTimer,
  describeTitle,
  h,
  mountChoice,
  mountGameOver,
  mountInventory,
  mountCharacters,
  mountKeywords,
  mountPendingRequest,
  mountPopup,
  mountProfile,
  mountSaveSlots,
} from '../src/ui/panels.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

/** Minimal stub document: records listeners/text for callback tests. */
function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      remove() {},
      setAttribute(key, value) { this.attrs[key] = value; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    el.removeChild.bind(el);
    listeners.set(el, listeners);
    return el;
  };
  const root = makeEl('section');
  return {
    createElement: (tag) => makeEl(tag),
    createTextNode: (text) => ({ text }),
    root,
  };
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

function collectButtons(el, out = []) {
  if (el.tag === 'button') out.push(el);
  for (const child of el.children ?? []) {
    if (child && child.children) collectButtons(child, out);
  }
  return out;
}

function collectText(el) {
  const parts = [];
  if (typeof el.textContent === 'string' && el.textContent) parts.push(el.textContent);
  for (const child of el.children ?? []) {
    if (child && child.children) parts.push(collectText(child));
    else if (typeof child.text === 'string') parts.push(child.text);
  }
  return parts.join(' ');
}

test('inventory panel lists acquired items in slot order with callbacks', () => {
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  const empty = describeInventory(session.snapshot(), catalogs);
  assert.deepEqual(empty.entries, []);
  insertItem(session.game, 2);
  insertItem(session.game, 1);
  const model = describeInventory(session.snapshot(), catalogs);
  assert.deepEqual(model.entries.map((e) => e.slot), [0, 1]);
  assert.deepEqual(model.entries.map((e) => e.name), ['초', '라이터']);
  const calls = [];
  const panel = doc.createElement('section');
  mountInventory(doc, panel, model, {
    catalogs,
    onInspect: (slot) => calls.push(['inspect', slot]),
    onPickUse: (slot) => calls.push(['use', slot]),
    onCombine: (slot) => calls.push(['combine', slot]),
    onDisassemble: (slot) => calls.push(['disassemble', slot]),
  });
  const text = collectText(panel);
  assert.ok(text.includes('초') && text.includes('라이터'));
  const buttons = collectButtons(panel);
  assert.ok(buttons.length >= 8); // 4 actions x 2 items
  buttons[0].listeners.click();
  buttons[1].listeners.click();
  assert.deepEqual(calls.slice(0, 2), [['inspect', 0], ['use', 0]]);
});

test('characters/keywords panels show only unlocked states with exact text', () => {
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  let snap = session.snapshot();
  assert.deepEqual(describeCharacters(snap, catalogs).entries, []);
  // The opening path grants keywords 0,1,2,79 (native value 2).
  assert.deepEqual(
    describeKeywords(snap, catalogs).entries.map((k) => k.subject),
    ['의문의 초대', '각자의 사연', '키워드 파일', '퀵세이브'],
  );
  // Door event grants 7 character rows + 인물 파일/폐소공포증 keywords.
  session.inspect(2);
  driveIdle(session);
  snap = session.snapshot();
  const chars = describeCharacters(snap, catalogs);
  assert.equal(chars.entries.length, 7);
  const panel = doc.createElement('section');
  mountCharacters(doc, panel, chars);
  assert.ok(collectText(panel).includes('김주환'));
  const keywords = describeKeywords(snap, catalogs);
  assert.ok(keywords.entries.length >= 2);
  const kwPanel = doc.createElement('section');
  mountKeywords(doc, kwPanel, keywords);
  const kwText = collectText(kwPanel);
  assert.ok(kwText.includes('인물 파일') && kwText.includes('폐소공포증'));
});

test('character panel marks the selected profile, keeps row callbacks', async () => {
  const { selectUseCharacter, isRoomIdle: idle } = await import('../src/game/player-actions.js');
  const { getCharacterProfile } = await import('../src/resources/catalogs.js');
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  let snap = session.snapshot();
  assert.ok(idle(snap));
  // No selection yet: profile -1, single-row fallback -1, nothing marked.
  let model = describeCharacters(snap, catalogs);
  assert.equal(model.selectedProfile, -1);
  assert.deepEqual(model.selectedRows, []);
  assert.equal(model.selectedRow, -1);

  // Select acquired row 0 (Kim): stores profile 1, visual marker follows profile.
  assert.equal(getCharacterProfile(catalogs, 0), 1);
  selectUseCharacter(session, snap, catalogs, 0);
  snap = session.snapshot();
  assert.deepEqual([...snap.useData], [-1, -1, 1]);
  model = describeCharacters(snap, catalogs);
  assert.equal(model.selectedProfile, 1);
  assert.deepEqual(model.selectedRows, [0]);
  assert.equal(model.selectedRow, 0);
  // Locked alternate row 1 shares profile 1 but stays hidden.
  assert.ok(!model.entries.some((entry) => entry.row === 1));

  const panel = doc.createElement('section');
  const used = [];
  const { mountCharacters: mountChars } = await import('../src/ui/panels.js');
  mountChars(doc, panel, model, { onSelectUse: (row) => used.push(row) });
  const text = collectText(panel);
  assert.ok(text.includes('김주환 [선택됨]'));
  assert.ok(!text.includes('임선호 [선택됨]'));
  const buttons = collectButtons(panel);
  assert.ok(buttons.length >= model.entries.length);
  buttons[0].listeners.click();
  assert.deepEqual(used.slice(0, 1), [model.entries[0].row]);

  // Wrong-profile selection is still profile-consistent (row 2 -> profile 2).
  selectUseCharacter(session, session.snapshot(), catalogs, 2);
  model = describeCharacters(session.snapshot(), catalogs);
  assert.equal(model.selectedProfile, 2);
  assert.deepEqual(model.selectedRows, [2]);
});

test('choice panel keeps original labels and never autoselects', () => {
  const doc = stubDoc();
  assert.equal(describeChoice({ wait: null, select: null, dialogue: null }), null);
  const snap = {
    wait: 'select',
    dialogue: { rawText: '어찌할까?' },
    select: {
      bodyTextId: 9,
      options: [
        { labelTextId: 10, labelText: '문', questId: 3 },
        { labelTextId: 11, labelText: '상자', questId: 4 },
      ],
      selected: 0,
    },
  };
  const model = describeChoice(snap);
  assert.equal(model.body, '어찌할까?');
  assert.deepEqual(model.options.map((o) => o.labelText), ['문', '상자']);
  const chosen = [];
  const panel = doc.createElement('section');
  mountChoice(doc, panel, model, { onChoose: (index) => chosen.push(index) });
  const buttons = collectButtons(panel);
  assert.equal(buttons.length, 2);
  assert.equal(chosen.length, 0); // mounting never answers
  buttons[1].listeners.click();
  assert.deepEqual(chosen, [1]);
});

test('popup panel surfaces the matching acquisition with a single confirm', () => {
  const doc = stubDoc();
  assert.equal(describePopup({ wait: null, popup: null }, catalogs), null);
  const itemSnap = { wait: 'popup', popup: { type: 0, itemId: 1, arg: 0 } };
  const item = describePopup(itemSnap, catalogs);
  assert.equal(item.heading, '아이템 입수');
  assert.equal(item.subject, '라이터');
  const dismissed = [];
  const panel = doc.createElement('section');
  mountPopup(doc, panel, item, { onDismiss: (type) => dismissed.push(type) });
  assert.ok(collectText(panel).includes('라이터'));
  const buttons = collectButtons(panel);
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].textContent, '확인');
  buttons[0].listeners.click();
  assert.deepEqual(dismissed, [0]);
  const char = describePopup({ wait: 'popup', popup: { type: 1, characterRow: 0, arg: -1 } }, catalogs);
  assert.equal(char.heading, '캐릭터 갱신');
  assert.equal(char.subject, '김주환');
  const keyword = describePopup({ wait: 'popup', popup: { type: 2, keywordId: 3, arg: -1 } }, catalogs);
  assert.equal(keyword.heading, '키워드 입수');
  assert.equal(keyword.subject, '인물 파일');
});

test('pending requests never offer fake success/skip/solve buttons', () => {
  const doc = stubDoc();
  assert.equal(describePendingRequest({ pendingRequest: null }), null);
  const panel = doc.createElement('section');
  mountPendingRequest(doc, panel, describePendingRequest({ pendingRequest: { type: 'minigame', id: 4 } }));
  const text = collectText(panel);
  assert.ok(text.includes('미니게임'));
  const buttons = collectButtons(panel);
  assert.equal(buttons.length, 0);
  for (const label of ['성공', '스킵', '해결', '통과']) assert.ok(!text.includes(label));
  const over = doc.createElement('section');
  mountPendingRequest(doc, over, { type: 'gameover', id: 1 });
  assert.ok(collectText(over).includes('게임 오버'));
});

test('save slots label empty/invalid/ready honestly with guarded actions', () => {
  const doc = stubDoc();
  const model = describeSaveSlots([
    { slot: 'manual:0', state: 'empty' },
    { slot: 'manual:1', state: 'invalid', reason: 'save data corrupt (not JSON)' },
    { slot: 'manual:2', state: 'ready', kind: 'manual', savedAt: '2026-09-10', mapId: 0 },
  ]);
  const calls = [];
  const panel = doc.createElement('section');
  mountSaveSlots(doc, panel, model, {
    onSave: (slot) => calls.push(['save', slot]),
    onLoad: (slot) => calls.push(['load', slot]),
  });
  const text = collectText(panel);
  assert.ok(text.includes('빈슬롯') && text.includes('손상됨') && text.includes('맵 0'));
  const buttons = collectButtons(panel);
  // save: manual:0, manual:2 enabled; load: manual:2 enabled only.
  const enabled = (button) => !button.disabled;
  const saves = buttons.filter((b) => b.textContent === '저장');
  const loads = buttons.filter((b) => b.textContent === '불러오기');
  assert.deepEqual(saves.map(enabled), [true, false, true]);
  assert.deepEqual(loads.map(enabled), [false, false, true]);
});

test('timer and title models stay data-pure', () => {
  assert.deepEqual(describeTimer({ timer: { minutes: 5, running: true } }), { minutes: 5, running: true });
  assert.deepEqual(describeTimer({}), { minutes: 0, running: false });
  const title = describeTitle({ id: 0, floor: '5층', name: '시작의 관' });
  assert.equal(title.name, '시작의 관');
  assert.equal(describeTitle(null), null);
  const doc = stubDoc();
  const el = h(doc, 'p', { text: 'hello' }, [' world']);
  assert.equal(collectText(el), 'hello  world');
});

test('profile panel reveals acquired endings only, gates new-cycle', async () => {
  const { createProfile, unlockEnding } = await import('../src/storage/profile.js');
  const doc = stubDoc();
  const fresh = describeProfile(createProfile(), catalogs);
  assert.deepEqual(fresh.unlocked, []);
  assert.equal(fresh.lockedCount, 18);
  assert.equal(fresh.canNewCycle, false);
  const panel = doc.createElement('section');
  mountProfile(doc, panel, fresh, {});
  assert.ok(collectText(panel).includes('미해금'));
  assert.equal(collectButtons(panel).length, 0); // no new-cycle without ending 1
  const profile = createProfile();
  unlockEnding(profile, 1);
  unlockEnding(profile, 16);
  const model = describeProfile(profile, catalogs);
  assert.equal(model.unlocked.length, 2);
  assert.equal(model.unlocked[0].title, '종극');
  assert.equal(model.canNewCycle, true);
  const panel2 = doc.createElement('section');
  const calls = [];
  mountProfile(doc, panel2, model, { onNewCycle: () => calls.push('newcycle') });
  const text = collectText(panel2);
  assert.ok(text.includes('종극'));
  assert.ok(!text.includes('타임 오버')); // locked endings never revealed
  const buttons = collectButtons(panel2);
  assert.equal(buttons.length, 1);
  buttons[0].listeners.click();
  assert.deepEqual(calls, ['newcycle']);
  assert.equal(describeProfile(null, catalogs), null);
  // All 18 content endings unlocked: 0 locked, reserved bits not shown.
  const full = createProfile();
  for (let id = 0; id < 18; id++) unlockEnding(full, id);
  unlockEnding(full, 20); // reserved bit: preserved, never rendered
  const fullModel = describeProfile(full, catalogs);
  assert.equal(fullModel.unlocked.length, 18);
  assert.equal(fullModel.lockedCount, 0);
  assert.ok(fullModel.unlocked.every((entry) => entry.id < 18));
  // Byte 2 holds bits 16, 17 (content) plus reserved bit 20.
  assert.deepEqual(full.endings, [255, 255, 1 | 2 | 16]);
});

test('game-over panel is kind-specific readonly with no fake success', () => {
  const doc = stubDoc();
  assert.equal(describeGameOver({ wait: null, pendingRequest: null }), null);
  assert.deepEqual(describeGameOver({ wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 } }), { kind: 2 });
  for (const kind of [0, 1, 2, 3]) {
    const panel = doc.createElement('section');
    mountGameOver(doc, panel, { kind }, {
      onConfirm: () => { throw new Error('native terminal owns resolution'); },
      onMenu: () => { throw new Error('native terminal owns resolution'); },
    });
    const buttons = collectButtons(panel);
    assert.equal(buttons.length, 0);
    const text = collectText(panel);
    assert.ok(!text.includes('성공'));
    assert.ok(text.includes('게임 오버'));
  }
  const empty = doc.createElement('section');
  mountGameOver(doc, empty, null, {});
  assert.equal(collectButtons(empty).length, 0);
});
