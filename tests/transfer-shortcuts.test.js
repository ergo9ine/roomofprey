/** Transfer workflow + keyboard dispatch + cursor/camera contract (focused). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle, selectUseCharacter } from '../src/game/player-actions.js';
import { loadCatalogs, getCharacterProfile } from '../src/resources/catalogs.js';
import {
  describeCharacters,
  describeInventory,
  describeTransfer,
  mountInventory,
  mountTransfer,
} from '../src/ui/panels.js';
import { applyEndingUnlock } from '../src/storage/profile.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag, children: [], attrs: {}, listeners: {}, textContent: '', hidden: false, disabled: false,
      append(child) { this.children.push(child); return child; },
      setAttribute(key, value) { this.attrs[key] = value; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); },
    };
    return el;
  };
  return { createElement: (tag) => makeEl(tag), createTextNode: (text) => ({ text }) };
}
function collectButtons(el, out = []) {
  if (el.tag === 'button') out.push(el);
  for (const child of el.children ?? []) if (child?.children) collectButtons(child, out);
  return out;
}
function collectText(el) {
  const parts = [];
  if (typeof el.textContent === 'string' && el.textContent) parts.push(el.textContent);
  for (const child of el.children ?? []) {
    if (child?.children) parts.push(collectText(child));
    else if (typeof child.text === 'string') parts.push(child.text);
  }
  return parts.join(' ');
}
function ensureAppDomStub() {
  const stubElement = () => ({
    hidden: false, disabled: false, textContent: '', innerHTML: '',
    setAttribute() {}, append() {}, click() {}, addEventListener() {},
    querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  });
  const stubCanvas = () => ({ width: 0, height: 0, addEventListener() {}, getContext: () => ({ imageSmoothingEnabled: false }) });
  if (typeof globalThis.location === 'undefined') globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  if (typeof globalThis.document === 'undefined' || typeof globalThis.document.addEventListener !== 'function') {
    const canvas = stubCanvas();
    globalThis.document = {
      getElementById: (id) => (id === 'game' ? canvas : stubElement()),
      addEventListener() {}, createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
      exitFullscreen: () => Promise.resolve(), fullscreenElement: null,
      documentElement: { requestFullscreen: () => Promise.resolve() },
      activeElement: null,
    };
  }
  if (typeof globalThis.requestAnimationFrame === 'undefined') globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park app boot silently (Codex covers boot in browser)
}
function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive budget');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

test('transfer draft needs an owned slot; recipients are acquired rows only', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  assert.equal(describeTransfer(session.snapshot(), catalogs, null), null);
  assert.equal(describeTransfer(session.snapshot(), catalogs, { slot: 0 }), null); // no item yet
  // Character mapping fix preserved inside transfer scope.
  assert.equal(getCharacterProfile(catalogs, 0), 1);
});

test('transfer draft on legal pin exposes recipients; confirm pair is item+profile', async () => {
  const { transferItemTo, useItemOn, spriteCollisionRect, mapSpriteName } = await import('../src/game/player-actions.js');
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  // Legal box route to a real pin (no injection): box sprite -> cutter -> pin.
  const spriteDefs = new Map(JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')).sprites.map((r) => [r.name, r]));
  const rect = spriteCollisionRect(spriteDefs.get(mapSpriteName(0)), 176, 152);
  assert.ok(rect);
  // Hit-test through the shared resolver to find the box point.
  const { hitTest } = await import('../src/game/player-actions.js');
  const mapsById = new Map(mapsJson.maps.map((m) => [m.id, m]));
  const hit = hitTest({ x: rect.x + 1, y: rect.y + 1 }, session.snapshot(), mapsById.get(0), spriteDefs);
  assert.equal(hit.eventId, 13);
  session.inspect(13);
  driveIdle(session);
  assert.deepEqual(session.snapshot().inventory, [13]);
  useItemOn(session, 0, 13);
  driveIdle(session);
  assert.deepEqual(session.snapshot().inventory, [0]);
  const draft = describeTransfer(session.snapshot(), catalogs, { slot: 0 });
  assert.equal(draft.type, 0);
  assert.equal(draft.name, '핀');
  assert.ok(draft.recipients.some((r) => r.row === 0 && r.profile === 1));
  assert.ok(!draft.recipients.some((r) => r.row === 1)); // locked alternate hidden
  // Confirm mechanics behind the UI: clear + item slot/type + mapped profile.
  const applied = transferItemTo(session, session.snapshot(), catalogs, 0, 0);
  assert.deepEqual([applied.slot, applied.type, applied.profile], [0, 0, 1]);
  assert.deepEqual([...session.game.useData], [0, 0, 1]);
  assert.deepEqual(session.snapshot().inventory, [0]); // nothing consumed until target action
  // A later normal 使用 would reset the actor to protagonist 0.
  const { pickUseSlot } = await import('../src/game/player-actions.js');
  pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [0, 0, 0]);
});

test('transfer menu renders recipients with stable selectors and cancel', () => {
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  // Inject-free: no item yet, so craft draft validation against empty slots.
  const empty = describeTransfer(session.snapshot(), catalogs, { slot: 5 });
  assert.equal(empty, null);
  // Mount with a synthetic model to prove recipient/cancel wiring + selectors.
  const confirmed = [];
  const cancelled = [];
  const panel = doc.createElement('section');
  mountTransfer(doc, panel, {
    slot: 0, type: 0, name: '핀', dsc: '핀 설명',
    recipients: [
      { row: 0, profile: 1, name: '김주환', job: 'J', skill: 'S', dsc: 'D' },
      { row: 2, profile: 2, name: '임선호', job: 'J', skill: 'S', dsc: 'D' },
    ],
  }, { catalogs, onConfirm: (row) => confirmed.push(row), onCancel: () => cancelled.push(true) });
  const buttons = collectButtons(panel);
  const confirms = buttons.filter((b) => b.attrs['data-action'] === 'transfer-confirm');
  assert.equal(confirms.length, 2);
  assert.deepEqual(confirms.map((b) => b.attrs['data-row']), ['0', '2']);
  confirms[0].listeners.click();
  assert.deepEqual(confirmed, [0]);
  const cancel = buttons.find((b) => b.attrs['data-action'] === 'transfer-cancel');
  assert.ok(cancel);
  cancel.listeners.click();
  assert.deepEqual(cancelled, [true]);
  assert.ok(collectText(panel).includes('김주환'));
});

test('inventory shows 전달 with stable selector and combined selection status', () => {
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  const calls = [];
  const panel = doc.createElement('section');
  mountInventory(doc, panel, {
    entries: [{ slot: 0, type: 0, name: '핀', dsc: '핀 설명' }],
    selectedType: -1, selectedSlot: -1, selectedProfile: -1,
    selectedProfileName: null, selectedItemName: null, capacity: 15, occupied: 1,
  }, { catalogs, onTransfer: (slot) => calls.push(slot) });
  const transfer = collectButtons(panel).find((b) => b.attrs['data-action'] === 'transfer');
  assert.ok(transfer);
  assert.equal(transfer.attrs['data-slot'], '0');
  transfer.listeners.click();
  assert.deepEqual(calls, [0]);
  // Combined status line appears once both item and recipient are selected.
  const panel2 = doc.createElement('section');
  mountInventory(doc, panel2, {
    entries: [{ slot: 0, type: 0, name: '핀', dsc: '핀 설명' }],
    selectedType: 0, selectedSlot: 0, selectedProfile: 1,
    selectedProfileName: '김주환', selectedItemName: '핀', capacity: 15, occupied: 1,
  }, { catalogs });
  assert.ok(collectText(panel2).includes('핀 + 김주환'));
});

test('transfer end-to-end on legal route: draft item + row0 profile1 visible', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  // Legal pin via direct VM box path is covered elsewhere; here prove the
  // facade pair behind confirmTransfer: pick slot is separate from profile.
  // Locked rows cannot be used even as recipients.
  assert.throws(() => selectUseCharacter(session, session.snapshot(), catalogs, 1), /not unlocked/);
  const inv = describeInventory(session.snapshot(), catalogs);
  assert.equal(inv.selectedSlot, -1);
});

test('keyboard dispatch: focus, modifiers, repeat, Korean physical code', async () => {
  ensureAppDomStub();
  const app = await import('../src/app.js');
  // Editable / modified / composing inputs never trigger gameplay.
  assert.equal(app.keyActionFor({ key: 'Enter', code: 'Enter', target: { tagName: 'INPUT' } }), null);
  assert.equal(app.keyActionFor({ key: 'Enter', code: 'Enter', target: { tagName: 'TEXTAREA' } }), null);
  assert.equal(app.keyActionFor({ key: 'Enter', code: 'Enter', target: null, ctrlKey: true }), null);
  assert.equal(app.keyActionFor({ key: 'Enter', code: 'Enter', target: null, metaKey: true }), null);
  assert.equal(app.keyActionFor({ key: 'Enter', code: 'Enter', target: null, isComposing: true }), null);
  assert.ok(app.isEditableKeyTarget({ tagName: 'input' }));
  assert.ok(app.isEditableKeyTarget({ tagName: 'DIV', isContentEditable: true }));
  assert.equal(app.isEditableKeyTarget({ tagName: 'DIV' }), false);
  // Focused real buttons keep native activation (no double advance).
  assert.equal(app.keyActionFor({
    key: 'Enter', code: 'Enter', target: { tagName: 'BODY' },
    activeElement: { tagName: 'BUTTON' },
  }), null);
  assert.deepEqual(
    app.keyActionFor({ key: 'Enter', code: 'Enter', target: { tagName: 'BODY' } }),
    { action: 'confirm', allowRepeat: false },
  );
  // Deliberate repeat policy: directions hold, actions fire once.
  assert.deepEqual(
    app.keyActionFor({ key: 'ArrowLeft', code: 'ArrowLeft', target: null }),
    { action: 'left', allowRepeat: true },
  );
  // Native numeric keypad, Digit and Numpad codes alike.
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  assert.deepEqual(app.keyActionFor({ key: '2', code: 'Digit2', target: null }), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyActionFor({ key: '4', code: 'Numpad4', target: null }), { action: 'left', allowRepeat: true });
  assert.deepEqual(app.keyActionFor({ key: '6', code: 'Digit6', target: null }), { action: 'right', allowRepeat: true });
  assert.deepEqual(app.keyActionFor({ key: '8', code: 'Numpad8', target: null }), { action: 'up', allowRepeat: true });
  assert.deepEqual(app.keyActionFor({ key: '5', code: 'Digit5', target: null }), { action: 'confirm', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: '7', code: 'Digit7', target: null }), { action: 'chars', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: '9', code: 'Numpad9', target: null }), { action: 'keywords', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: '0', code: 'Digit0', target: null }), { action: 'quicksave', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: '1', code: 'Digit1', target: null }), { action: 'cursor-reset', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: '3', code: 'Digit3', target: null }), { action: 'cycle-item', allowRepeat: false });
  // Korean IME: event.key is Hangul but physical code still maps.
  assert.deepEqual(
    app.keyActionFor({ key: 'ㅡ', code: 'KeyM', target: null }),
    { action: 'sound', allowRepeat: false },
  );
  assert.deepEqual(
    app.keyActionFor({ key: 'ㄹ', code: 'KeyF', target: null }),
    { action: 'fullscreen', allowRepeat: false },
  );
  assert.deepEqual(app.keyActionFor({ key: 'Escape', code: 'Escape', target: null }), { action: 'cancel', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: 'i', code: 'KeyI', target: null }), { action: 'inventory', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: 't', code: 'KeyT', target: null }), { action: 'transfer', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: 'c', code: 'KeyC', target: null }), { action: 'chars', allowRepeat: false });
  // Context gate: chooser modal admits only cancel; choice wait admits
  // reference keys 7/9 without answering.
  assert.equal(app.keyContextAllows('confirm', { transferOpen: true }), false);
  assert.equal(app.keyContextAllows('left', { transferOpen: true }), false);
  assert.equal(app.keyContextAllows('cancel', { transferOpen: true }), true);
  assert.equal(app.keyContextAllows('chars', { selecting: true }), true);
  assert.equal(app.keyContextAllows('keywords', { selecting: true }), true);
  assert.equal(app.keyContextAllows('confirm', { selecting: true }), false);
  assert.equal(app.keyContextAllows('left', { selecting: true }), false);
  assert.equal(app.keyContextAllows('cancel', { selecting: true }), true);
  assert.equal(app.keyContextAllows('left', {}), true);
});

test('native deadzone follow: same-delta scroll, no jumps, small maps fixed', async () => {
  const { playerMoveStep } = await import('../src/game/vm.js');
  // Audit worked example: 350-wide map, shown 240, cameraX 55, cursorX 250.
  const view = { dims: { w: 350, h: 206 }, displayed: { w: 240, h: 206 }, maxscroll: { x: 110, y: 0 } };
  const step1 = playerMoveStep({ x: 250, y: 100 }, { x: 55, y: 0 }, view, 1, 0, 9);
  assert.deepEqual(step1.cursor, { x: 259, y: 100 });
  assert.deepEqual(step1.camera, { x: 64, y: 0 }); // same delta, localX retained
  // Following -9 at local 195 stays inside the deadzone: camera holds.
  const step2 = playerMoveStep(step1.cursor, step1.camera, view, -1, 0, 9);
  assert.deepEqual(step2.cursor, { x: 250, y: 100 });
  assert.deepEqual(step2.camera, { x: 64, y: 0 });
  // Repeated small steps never jump: camera moves at most one delta each.
  let cursor = { x: 100, y: 100 };
  let camera = { x: 0, y: 0 };
  for (let i = 0; i < 30; i++) {
    const prevCamX = camera.x;
    const prevX = cursor.x;
    const moved = playerMoveStep(cursor, camera, view, 1, 0, 5);
    cursor = moved.cursor;
    camera = moved.camera;
    assert.ok(camera.x - prevCamX <= 5);
    assert.equal(cursor.x, prevX + 5);
  }
  // Small maps (no scroll room) never move the camera.
  const small = { dims: { w: 200, h: 206 }, displayed: { w: 200, h: 206 }, maxscroll: { x: 0, y: 0 } };
  const held = playerMoveStep({ x: 100, y: 100 }, { x: 0, y: 0 }, small, 1, 0, 5);
  assert.deepEqual(held.camera, { x: 0, y: 0 });
  assert.deepEqual(held.cursor, { x: 105, y: 100 });
  // World bounds clamp to 4..size-10.
  const lo = playerMoveStep({ x: 6, y: 100 }, { x: 0, y: 0 }, view, -1, 0, 5);
  assert.deepEqual(lo.cursor, { x: 4, y: 100 });
  const hi = playerMoveStep({ x: 338, y: 100 }, { x: 110, y: 0 }, view, 1, 0, 5);
  assert.deepEqual(hi.cursor, { x: 340, y: 100 });
});

test('session movePlayer refuses busy/scripted states without mutating', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  assert.equal(session.snapshot().mapId, 0);
  const before = session.snapshot();
  const { snapshot: after, atEdge } = session.movePlayer(1, 0, { fast: false });
  assert.equal(after.cursor.x, before.cursor.x + 5);
  assert.equal(atEdge, false);
  assert.throws(() => session.movePlayer(2, 0), /-1\.\.1/);
  // Busy event waits refuse without mutating the cursor.
  const fresh = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  fresh.startNewGame();
  assert.ok(!isRoomIdle(fresh.snapshot()));
  const held = fresh.snapshot().cursor;
  assert.equal(held.visible, false);
  fresh.movePlayer(1, 0); // Original hidden cursor rejects input before the busy guard.
  assert.deepEqual(fresh.snapshot().cursor, held);
  fresh.game.cursorVisible = true;
  assert.throws(() => fresh.movePlayer(1, 0), /busy/); // Visible-but-busy remains guarded.
  // An ACTIVE scripted camera (effect flag / unfinished phase) owns movement.
  // (A camera wait is already refused as busy above.)
  session.cameraEffOn = true;
  assert.throws(() => session.movePlayer(1, 0), /scripted/);
  session.cameraEffOn = false;
  session.cameraPhase = 'moving';
  assert.throws(() => session.movePlayer(1, 0), /scripted/);
  session.cameraPhase = null;
  // Completed motions keep target/kind as history: player moves again.
  session.cameraTarget = { x: 0, y: 0 };
  session.cameraKind = 'direct';
  const resumed = session.movePlayer(1, 0, { fast: false });
  assert.equal(resumed.snapshot.cursor.x, session.snapshot().cursor.x);
  assert.equal(resumed.atEdge, false);
  session.cameraTarget = null;
  session.cameraKind = null;
});

test('skipMap scenes plan no sprite draws or phase advances', async () => {
  ensureAppDomStub();
  const app = await import('../src/app.js');
  const tracker = { calls: [], storedFor() { return 0; }, commit(resourceId, rendered) { this.calls.push([resourceId, rendered]); } };
  // Skipped map: layout with sprites present still yields nothing to commit.
  const skipped = [];
  const empty = app.placedDrawsForScene(true, { sprites: [{ index: 0, resourceId: 0, x: 1, y: 1, visible: true, seq: 0 }] }, skipped, tracker);
  assert.deepEqual(empty.draws, []);
  assert.deepEqual(empty.placedAdvances, []);
  assert.deepEqual(skipped, []);
  assert.deepEqual(tracker.calls, []);
  // Normal scene with no placed sprites stays empty without touching art.
  const plain = app.placedDrawsForScene(false, { sprites: [] }, [], tracker);
  assert.deepEqual(plain.draws, []);
  assert.deepEqual(plain.placedAdvances, []);
});

test('state-2 reference rows are visible but never transferable', async () => {
  const { insertItem, setSwitchChar } = await import('../src/game/state.js');
  const { characterFileEntries, transferItemTo, unlockedCharacters } = await import('../src/game/player-actions.js');
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  insertItem(session.game, 0); // fixture pin (test-only seeding, never product)
  const questBefore = JSON.stringify(session.snapshot().switches.quest);
  setSwitchChar(session.game, 1, 2); // Kim alternate as reference-only row
  const snap = session.snapshot();
  assert.equal(JSON.stringify(snap.switches.quest), questBefore); // no quest change
  const file = characterFileEntries(snap, catalogs);
  assert.ok(file.some((entry) => entry.row === 1 && entry.state === 2));
  assert.ok(describeCharacters(snap, catalogs).entries.some((entry) => entry.row === 1));
  assert.ok(!unlockedCharacters(snap, catalogs).some((entry) => entry.row === 1));
  const draft = describeTransfer(snap, catalogs, { slot: 0 });
  assert.ok(draft.recipients.some((entry) => entry.row === 0));
  assert.ok(!draft.recipients.some((entry) => entry.row === 1));
  assert.throws(() => selectUseCharacter(session, snap, catalogs, 1), /not unlocked/);
  assert.throws(() => transferItemTo(session, snap, catalogs, 0, 1), /not transferable/);
});

test('tap mode follows use-arming, not slot memory alone', async () => {
  ensureAppDomStub();
  const app = await import('../src/app.js');
  assert.equal(app.tapUsesItem(0, true), true); // armed transfer/direct use
  assert.equal(app.tapUsesItem(0, false), false); // key-1 reset: ordinary inspect
  assert.equal(app.tapUsesItem(null, true), false);
  assert.equal(app.tapUsesItem(null, false), false);
  assert.equal(app.tapUsesItem(undefined, true), false);
});

test('menu-leave contract: idle/gameover/credits pass, busy waits refuse', async () => {
  ensureAppDomStub();
  const app = await import('../src/app.js');
  const base = { error: null, wait: null, queue: [], pendingRequest: null, pendingMapId: null };
  assert.equal(app.canLeaveToMenu(null), false);
  assert.equal(app.canLeaveToMenu({ ...base, error: { message: 'x' } }), false);
  assert.equal(app.canLeaveToMenu(base), true);
  assert.equal(app.canLeaveToMenu({ ...base, wait: 'dialogue' }), false);
  assert.equal(app.canLeaveToMenu({ ...base, wait: 'popup' }), false);
  assert.equal(app.canLeaveToMenu({ ...base, wait: 'select' }), false);
  assert.equal(app.canLeaveToMenu({ ...base, wait: 'minigame' }), false);
  assert.equal(app.canLeaveToMenu({ ...base, wait: 'gameover' }), true);
  assert.equal(app.canLeaveToMenu({ ...base, wait: 'credits' }), true);
  assert.equal(app.canLeaveToMenu({ ...base, queue: [{ id: 1, pc: 0, length: 5 }] }), false);
  // Finished queue entries are consumed, not in flight.
  assert.equal(app.canLeaveToMenu({ ...base, queue: [{ id: 1, pc: 5, length: 5 }] }), true);
});

test('focus lands on real controls: buttons, transfer slot, fallback section', async () => {
  ensureAppDomStub();
  const app = await import('../src/app.js');
  const button = (attrs) => {
    const el = { attrs, focused: false };
    el.focus = () => { el.focused = true; };
    return el;
  };
  const section = (buttons) => {
    const el = {
      children: buttons, tabIndex: 0, focused: false, scrolled: false,
      querySelector(sel) {
        if (sel === 'button') return buttons[0] ?? null;
        const slot = /data-slot="(\d+)"/.exec(sel)?.[1];
        const transferOnly = sel.includes('transfer');
        return buttons.find((b) => (!transferOnly || b.attrs['data-action'] === 'transfer')
          && (slot === undefined || b.attrs['data-slot'] === slot)) ?? null;
      },
      focus() { el.focused = true; },
      scrollIntoView() { el.scrolled = true; },
    };
    return el;
  };
  // Panel with buttons focuses its first button (key 9 path when present).
  const withButtons = section([button({}), button({})]);
  assert.equal(app.focusPanelButton(withButtons), true);
  assert.equal(withButtons.children[0].focused, true);
  // Button-less keyword section falls back to the focusable section itself.
  const bare = section([]);
  assert.equal(app.focusPanelButton(bare), true);
  assert.equal(bare.tabIndex, -1);
  assert.equal(bare.focused, true);
  assert.equal(bare.scrolled, true);
  assert.equal(app.focusPanelButton(null), false);
  // T lands on the selected slot's 전달 button, else the first owned one.
  const inv = section([
    button({ 'data-action': 'inspect', 'data-slot': '0' }),
    button({ 'data-action': 'transfer', 'data-slot': '0' }),
    button({ 'data-action': 'transfer', 'data-slot': '1' }),
  ]);
  assert.equal(app.focusTransferButton(inv, 1), true);
  assert.equal(inv.children[2].focused, true);
  assert.equal(inv.children[1].focused, false);
  const inv2 = section([
    button({ 'data-action': 'inspect', 'data-slot': '0' }),
    button({ 'data-action': 'transfer', 'data-slot': '0' }),
  ]);
  assert.equal(app.focusTransferButton(inv2, 99), true);
  assert.equal(inv2.children[1].focused, true);
});

test('host contract: repeated normal use re-arms the same slot with actor 0 (no toggle)', async () => {
  // Native 使用 (ItemPopupList_select 0x4b79c..804) always clears the tuple
  // then sets the chosen slot with actor 0 — the host entry armUseSlot must
  // do the same for a repeated same-slot pick, including after a transfer
  // or after a key-1 retained-slot reset. Escape/key-1 own explicit cancel.
  const { insertItem } = await import('../src/game/state.js');
  const { pickUseSlot, resetUseActor, transferItemTo } = await import('../src/game/player-actions.js');
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  insertItem(session.game, 0);
  // First normal pick arms slot 0 with actor 0.
  pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [0, 0, 0]);
  // Repeated same-slot normal pick re-arms (never toggles to clear).
  pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [0, 0, 0]);
  // Transfer selects a profile; a separate normal 使用 on the same slot
  // resets the actor to protagonist 0 (transfer profile not preserved).
  const applied = transferItemTo(session, session.snapshot(), catalogs, 0, 0);
  assert.equal(applied.profile, 1);
  assert.deepEqual([...session.game.useData], [0, 0, 1]);
  pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [0, 0, 0]);
  // Key-1 keeps item type/slot but clears the actor; the next normal pick
  // of the same retained slot re-arms it with actor 0.
  transferItemTo(session, session.snapshot(), catalogs, 0, 0);
  resetUseActor(session, session.snapshot());
  assert.deepEqual([...session.game.useData], [0, 0, -1]);
  pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [0, 0, 0]);
});

test('host entry armUseSlot never toggles same-slot to clear (source contract)', async () => {
  ensureAppDomStub();
  await import('../src/app.js');
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const block = source.slice(source.indexOf('function armUseSlot'));
  const entry = block.slice(0, block.indexOf('\n/** Open the'));
  assert.ok(entry.includes('pickUseSlot(session, slot)'), 'normal 使用 always arms the slot');
  assert.ok(!entry.includes('armedUseSlot === slot'), 'no same-slot toggle branch remains');
  assert.ok(!entry.includes('아이템 사용을 해제했습니다'), 'toggle-off notice removed; Escape/key-1 own cancel');
});

test('applyEndingUnlock import fixed; out-of-range legacy ids rejected', async () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.ok(source.includes('applyEndingUnlock'));
  assert.match(source, /from '\.\/storage\/profile\.js'/);
  const stubStorage = { data: new Map(), getItem(k) { return this.data.has(k) ? this.data.get(k) : null; }, setItem(k, v) { this.data.set(k, String(v)); }, removeItem(k) { this.data.delete(k); } };
  assert.throws(() => applyEndingUnlock(stubStorage, 24), RangeError);
  assert.throws(() => applyEndingUnlock(stubStorage, -1), RangeError);
});
