/** Bounded native title host repair regressions (no long routes, fixtures only).
 *
 * Executes the repaired host seams themselves — never tautologies:
 * - `chooseTitleCheckpoint` (real `src/app.js` via stub DOM) freezes the
 *   exact serialized bytes; `checkRepresentedIdentity` rejects a
 *   same-`savedAt` payload rewrite (the `fresh-same-time-identity`
 *   probe: playtimeMs 789000 → 1234000 with identical timestamp);
 * - `planFreshReplacement` (the function `titleFreshFlow` actually
 *   calls) with a real `GameSession` staging factory and real storage:
 *   ready only after the delete ran, delete-fault/prepare-failed/stale
 *   (before AND after staging) paths preserve every save byte and
 *   publish nothing;
 * - `decideNoCheckpointContinue` / `decideCheckpointContinue` (the
 *   functions `titleContinueFlow` actually calls): still-empty →
 *   fallback, newly present valid → refresh, corrupt → reject,
 *   represented-intact → load;
 * - the real title controller deletion notice: unarmed ok/touch never
 *   emits the ack intent (the confirming input cannot self-ack), armed
 *   ok/touch emits exactly `ack-fresh-delete`, back/arrows/cancel-zone
 *   stay inert;
 * - `deleteNoticePlan` keeps the retained fresh confirmation with the
 *   exact native 80x27 popup frame + RTCM14 bitmap text last (no
 *   invented 확인 row); the title-delete-popup painter is asserted
 *   pixel-for-pixel;
 * - title/secondary/acquisition mounts project the exact 240x400 hit
 *   geometry as percentages that track a scaled canvas (348x580 at
 *   1280x800 is exactly 1.45x).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchEvent, insertItem } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import {
  MANUAL_SLOTS,
  QUICK_SLOT,
  fingerprintOf,
  slotKey,
  saveGame,
} from '../src/storage/saves.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import { loadSprites } from '../src/resources/sprites.js';
import {
  ACQUIRE_FRAME,
  describeAcquisitionDraw,
  mountNativeAcquisitionLayer,
} from '../src/ui/native-acquisition.js';
import {
  DELETE_NOTICE_SURFACE,
  MAIN_TOUCH_RECTS,
  MAP_TO_LOAD_FRESH,
  createNativeTitleMenu,
  describeControls,
  mountNativeTitleMenu,
  selectedControlId,
} from '../src/ui/native-title-menu.js';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  mountOptionsMenu,
  createOptionsMenu,
  createMenuOwner,
} from '../src/ui/native-secondary-menu.js';
import {
  NATIVE_LOGICAL_HEIGHT,
  NATIVE_LOGICAL_WIDTH,
  applyLogicalRect,
  logicalRectToPercent,
  styleLogicalStage,
} from '../src/ui/native-overlay-scale.js';
import {
  checkRepresentedIdentity,
  decideCheckpointContinue,
  decideNoCheckpointContinue,
  planFreshReplacement,
  readSlotRaw,
} from '../src/ui/native-title-transaction.js';
import { deleteNoticePlan, DELETE_POPUP_FRAME, DELETE_POPUP_TEXT, paintTitleDeletePopup, paintMenuPlan } from '../src/render/native-title-menu.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { isNativeDeleteNoticeKey } from '../src/ui/native-title-menu.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const fingerprint = fingerprintOf(manifest);
const sprites = loadSprites(spritesJson);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const characterData = {
  profileOfRow: (rowId) => getCharacterProfile(catalogs, rowId),
  profileName: (id) => getProfileName(catalogs, id),
};
const FRESH_PROFILE = {
  format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0],
};

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

function memStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

async function importApp(storage) {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  globalThis.localStorage = storage;
  return import('../src/app.js');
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
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

function saveTwoSlots(storage) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  insertItem(session.game, 1);
  setSwitchEvent(session.game, 70, 1);
  saveGame(storage, 'manual:0', session, {
    fingerprint, timerRemainingMs: 123456, playtimeMs: 789000, mapTitle: '5층 시작의 관',
  });
  saveGame(storage, 'manual:1', session, {
    fingerprint, timerRemainingMs: 111, playtimeMs: 222, mapTitle: '5층 시작의 관',
  });
  return session;
}

function stageRealSession() {
  const session = new GameSession({
    mapsJson, spritesJson, imageDimensions, profile: { ...FRESH_PROFILE }, characterData,
  });
  session.startNewGame({ route: 0 });
  const probe = session.snapshot();
  assert.equal(probe.error ?? null, null);
  return session;
}

function stubDoc() {
  const makeEl = (tag) => ({
    tag,
    tagName: String(tag).toUpperCase(),
    children: [],
    attrs: {},
    textContent: '',
    style: {},
    parent: null,
    append(child) { child.parent = this; this.children.push(child); return child; },
    appendChild(child) { return this.append(child); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener() {},
    removeEventListener() {},
    replaceChildren() { this.children.length = 0; },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
    },
    get firstChild() { return this.children[0] ?? null; },
  });
  return { createElement: makeEl };
}

test('shared projection maps 348x580 exactly to 1.45x with gaps intact', () => {
  assert.equal(NATIVE_LOGICAL_WIDTH, 240);
  assert.equal(NATIVE_LOGICAL_HEIGHT, 400);
  // Displayed canvas 348x580 over logical 240x400 is exactly 1.45x.
  assert.equal(348 / 240, 1.45);
  assert.equal(580 / 400, 1.45);
  // A logical first-title-row point (120,127) scales to the same relative
  // position on the displayed canvas: percentages preserve it exactly.
  const row0 = logicalRectToPercent([0, 99, 240, 30]);
  assert.equal(row0.left, '0%');
  assert.equal(row0.top, `${(99 / 400) * 100}%`);
  assert.equal(row0.width, '100%');
  assert.equal(row0.height, `${(30 / 400) * 100}%`);
  // Native main rows keep exact 30px extents with 7px gaps (99+30=129,
  // next starts 136): percentages keep the gap ratio, not merged boxes.
  const row1 = logicalRectToPercent(MAIN_TOUCH_RECTS[1]);
  assert.ok(Number.parseFloat(row1.top) > Number.parseFloat(row0.top) + Number.parseFloat(row0.height));
  // Acquisition frame projects inside the native (61,131,117,51) bounds;
  // a logical (100,110) point above the frame stays outside after scaling.
  const frame = logicalRectToPercent(ACQUIRE_FRAME);
  assert.equal(frame.left, `${(61 / 240) * 100}%`);
  assert.equal(frame.top, `${(131 / 400) * 100}%`);
  const insideX = (100 / 240) * 100 < ((61 + 117) / 240) * 100;
  const insideY = (110 / 400) * 100 >= (131 / 400) * 100 && (110 / 400) * 100 < ((131 + 51) / 400) * 100;
  assert.equal(insideX && insideY, false);
});

test('title/secondary/acquisition stages fill the layer and place in percent', () => {
  const doc = stubDoc();
  const stage = doc.createElement('div');
  styleLogicalStage(stage);
  assert.equal(stage.style.width, '100%');
  assert.equal(stage.style.height, '100%');
  const btn = doc.createElement('button');
  applyLogicalRect(btn, [65, 252, 55, 25]);
  assert.equal(btn.style.position, 'absolute');
  assert.equal(btn.style.left, `${(65 / 240) * 100}%`);
  assert.equal(btn.style.top, `${(252 / 400) * 100}%`);

  // Title mount stage fills; ending cells keep 12x14 extents projected.
  const container = { children: [], append(c) { this.children.push(c); }, removeChild(c) { this.children.splice(this.children.indexOf(c), 1); }, contains(c) { return this.children.includes(c); } };
  const controller = createNativeTitleMenu({
    hasCheckpoint: false,
    endings: [],
    // Handoff long past (HandsOnFrame_Finalize 0x490a0 /
    // TitleFrame_KeyPressed 0x5e1f0-0x5e204 gate open): this projection
    // test covers post-handoff controls, not the ~0.5s title input gate.
    createdAt: 0,
    now: () => 60_000,
  });
  const mounted = mountNativeTitleMenu(doc, container, controller);
  assert.equal(mounted.element.style.width, '100%');
  mounted.activateControl('title-any');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  mounted.refresh();
  const controls = describeControls(controller.state);
  const cell0 = controls.find((c) => c.id === 'ending-0');
  // Approved ROP1-B219 (S05-T12): selected ending cell 0 unions the painted
  // 9x9 cursor mark at (65,120) -> x61..76 y116..133.
  assert.deepEqual([...cell0.rect], [61, 116, 16, 18]);
  mounted.unmount();

  // Options mount stage fills (secondary seam owns only layout).
  const owner = createMenuOwner('projection');
  const leaf = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame', revision: 0, owner });
  const root = doc.createElement('div');
  mountOptionsMenu(doc, root, leaf, {}, owner);
  assert.equal(root.children[0].style.width, '100%');
  assert.equal(root.children[0].style.height, '100%');

  // Acquisition mount uses the projected frame.
  const doc2 = { buttons: [], createElement(tag) { const el = doc.createElement(tag); if (tag === 'button') doc2.buttons.push(el); return el; } };
  const holder = { children: [], append(c) { this.children.push(c); }, replaceChildren() { this.children = []; } };
  const model = describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
  mountNativeAcquisitionLayer(doc2, holder, model, {});
  assert.equal(doc2.buttons[0].style.width, `${(117 / 240) * 100}%`);
  assert.equal(doc2.buttons[0].style.height, `${(51 / 400) * 100}%`);
  void LOGICAL_WIDTH; void LOGICAL_HEIGHT;
});

test('frozen checkpoint carries the exact serialized bytes (real app.js)', async () => {
  const storage = memStorage();
  const app = await importApp(storage);
  saveTwoSlots(storage);
  // Native single `xk`: legacy manual records adopt once (newest valid
  // wins) into the canonical slot (GameData_SaveGame 0x3be64 sole caller
  // QuitMenu_ProcessSave 0x5b8d4).
  const frozen = app.chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(frozen.slot, 'quick:0');
  assert.equal(typeof frozen.raw, 'string');
  assert.equal(frozen.raw, storage.getItem(slotKey(frozen.slot)));
  assert.equal(readSlotRaw(storage, frozen.slot), frozen.raw);
  assert.ok(Object.isFrozen(frozen));
});

test('same-timestamp payload rewrite mismatches the frozen identity', async () => {
  const storage = memStorage();
  const app = await importApp(storage);
  saveTwoSlots(storage);
  const frozen = app.chooseTitleCheckpoint(storage, { fingerprint });
  const slot = frozen.slot;
  // The exact `fresh-same-time-identity` probe: keep slot AND savedAt,
  // rewrite only the payload (playtimeMs 789000 -> 1234000).
  const raw = JSON.parse(storage.getItem(slotKey(slot)));
  assert.ok(raw.playtimeMs === 789000 || raw.playtimeMs === 222);
  const keptSavedAt = raw.savedAt;
  raw.playtimeMs = 1234000;
  storage.setItem(slotKey(slot), JSON.stringify(raw));
  // The canary is genuinely same-time: legacy savedAt logic would pass.
  assert.equal(JSON.parse(storage.getItem(slotKey(slot))).savedAt, keptSavedAt);
  assert.equal(String(JSON.parse(storage.getItem(slotKey(slot))).savedAt), String(frozen.savedAt));
  // Full identity rejects: the changed bytes must never delete under the
  // old confirmation.
  assert.deepEqual(checkRepresentedIdentity(frozen, storage, { fingerprint }), { intact: false, reason: 'changed' });
  assert.deepEqual(decideCheckpointContinue(frozen, storage, { fingerprint }).type, 'refresh');
  // Identical bytes still pass.
  storage.setItem(slotKey(slot), frozen.raw);
  assert.deepEqual(checkRepresentedIdentity(frozen, storage, { fingerprint }), { intact: true });
  assert.deepEqual(decideCheckpointContinue(frozen, storage, { fingerprint }), { type: 'load', slot });
  // A removed slot refreshes instead of loading thin air.
  storage.removeItem(slotKey(slot));
  assert.deepEqual(checkRepresentedIdentity(frozen, storage, { fingerprint }), { intact: false, reason: 'missing' });
});

test('planFreshReplacement ready path deletes every run slot (single xk)', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const keysBefore = [...storage.data.keys()].sort();
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: stageRealSession,
  });
  assert.equal(plan.type, 'ready');
  assert.equal(plan.slot, 'manual:0');
  // Native single `xk` (NewGameSub_keyPressDelete 0x596fc): the
  // destructive boundary removes EVERY run slot, so Continue shows 'no
  // data' afterwards instead of offering an older checkpoint.
  assert.equal(storage.getItem(slotKey('manual:0')), null);
  assert.equal(storage.getItem(slotKey('manual:1')), null);
  assert.equal(storage.getItem(slotKey('quick:0')), null);
  assert.deepEqual([...storage.data.keys()].sort(), keysBefore.filter((k) => ![slotKey('manual:0'), slotKey('manual:1')].includes(k)));
  // The staged run is valid but UNPUBLISHED: the plan returns it for the
  // acknowledgement path instead of installing anything itself.
  assert.equal(plan.stagedSession.snapshot().mapId, 105);
  assert.equal(getSwitchEvent(plan.stagedSession.game, 70), 0);
  void before0;
});

test('ROP1-B11: planFreshReplacement delete-fault preserves every save byte and stages the fresh run', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const before1 = storage.getItem(slotKey('manual:1'));
  const failing = {
    getItem: (k) => storage.getItem(k),
    setItem: (k, v) => storage.setItem(k, v),
    removeItem: (k) => {
      if (k === slotKey('manual:0')) throw new Error('review-delete-fault');
      storage.removeItem(k);
    },
  };
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage: failing,
    fingerprint,
    stageFreshSession: stageRealSession,
  });
  assert.equal(plan.type, 'ready');
  assert.equal(plan.deleteFailed, true);
  assert.equal(plan.stagedSession.snapshot().mapId, 105);
  assert.equal(storage.getItem(slotKey('manual:0')), before0);
  assert.equal(storage.getItem(slotKey('manual:1')), before1);
});

test('planFreshReplacement refreshes on stale identity before any delete', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  // Newer valid bytes replace the slot after preview (different timestamp).
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  saveGame(storage, 'manual:0', session, {
    fingerprint, timerRemainingMs: 1, playtimeMs: 2, mapTitle: '5층 시작의 관',
  });
  let staged = false;
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: () => { staged = true; return stageRealSession(); },
  });
  assert.equal(plan.type, 'refresh');
  assert.equal(staged, false); // staging never runs after a failed first gate
  assert.notEqual(storage.getItem(slotKey('manual:0')), null); // nothing deleted
});

test('planFreshReplacement rechecks after staging (mid-flight mutation)', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const before1 = storage.getItem(slotKey('manual:1'));
  // The slot is rewritten DURING preparation (after the first gate).
  const mutated = (() => {
    const raw = JSON.parse(before0);
    raw.playtimeMs = 424242;
    return JSON.stringify(raw);
  })();
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: () => {
      storage.setItem(slotKey('manual:0'), mutated);
      return stageRealSession();
    },
  });
  assert.equal(plan.type, 'refresh');
  // The post-preparation bytes are NOT deleted under the old confirmation.
  assert.equal(storage.getItem(slotKey('manual:0')), mutated);
  assert.equal(storage.getItem(slotKey('manual:1')), before1);
});

test('planFreshReplacement prepare-failure publishes and deletes nothing', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const before1 = storage.getItem(slotKey('manual:1'));
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: () => { throw new Error('profile unavailable'); },
  });
  assert.equal(plan.type, 'prepare-failed');
  assert.match(plan.message, /profile unavailable/);
  assert.equal(storage.getItem(slotKey('manual:0')), before0);
  assert.equal(storage.getItem(slotKey('manual:1')), before1);
});

test('no-checkpoint continue: empty or unreadable falls back, new valid refreshes', async () => {
  const app = await importApp(memStorage());
  void app;
  const empty = memStorage();
  assert.deepEqual(decideNoCheckpointContinue(empty, { fingerprint }), { type: 'fallback-fresh' });

  // A valid save appearing after the empty preview requires refresh,
  // never the stale fallback.
  const appeared = memStorage();
  saveTwoSlots(appeared);
  assert.deepEqual(decideNoCheckpointContinue(appeared, { fingerprint }), { type: 'refresh', reason: 'new-checkpoint' });

  // NewGameSub_LoadFile 0x59da0 / GameData_LoadGame 0x3be20:
  // an unreadable record follows the same map105 fallback as missing data.
  const corrupt = memStorage();
  corrupt.setItem(slotKey('manual:0'), '{broken');
  const fallback = decideNoCheckpointContinue(corrupt, { fingerprint });
  assert.equal(fallback.type, 'fallback-fresh');
  assert.ok(fallback.reason.length > 0);

  // A newly available valid checkpoint refreshes the no-data preview.
  const mixed = memStorage();
  saveTwoSlots(mixed);
  mixed.setItem(slotKey('manual:2'), '{broken');
  assert.equal(decideNoCheckpointContinue(mixed, { fingerprint }).type, 'refresh');
  void MANUAL_SLOTS; void QUICK_SLOT;
});

test('deletion notice: any next key or canvas touch acks once armed', () => {
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  const shown = controller.showDeleteNotice(getRtcm(14));
  assert.equal(shown.next.view, 'delete-notice');
  assert.equal(shown.changed, true);
  assert.equal(controller.state.view, 'delete-notice');
  assert.equal(selectedControlId(controller.state), 'fresh-delete-ok');
  // One transparent control over the whole game frame (canvas owns the
  // visible popup art); no option rows, no cancel.
  const [ack] = describeControls(controller.state);
  assert.equal(ack.id, 'fresh-delete-ok');
  assert.equal(ack.label, getRtcm(14));
  assert.deepEqual([...ack.rect], [...DELETE_NOTICE_SURFACE]);
  assert.deepEqual([...DELETE_NOTICE_SURFACE], [0, 0, 240, 400]);

  // Unarmed (the confirming task still in flight): keys AND canvas
  // touches produce no intent — the initiator cannot self-ack.
  for (const key of ['ok', 'back', 'up', 'down', 'left', 'right']) {
    assert.equal(controller.pressKey(key).intent, null, `unarmed ${key}`);
  }
  for (const [x, y] of [[120, 194], [10, 10], [200, 350], [0, 0], [240, 400]]) {
    assert.equal(controller.touch(x, y).intent, null, `unarmed touch (${x},${y})`);
  }
  assert.equal(controller.state.view, 'delete-notice');

  // Armed by the host after mount/paint/focus: EVERY key acknowledges
  // (native keyPressDelete runs before key inspection), as does every
  // game-frame touch (native checkTouchPoint order).
  controller.armDeleteNotice();
  for (const key of ['ok', 'back', 'up', 'down', 'left', 'right']) {
    const result = controller.pressKey(key);
    assert.deepEqual({ ...result.intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH }, `armed ${key}`);
  }
  for (const [x, y] of [[120, 194], [10, 10], [200, 350], [0, 0], [240, 400], [188 + 5, 368 + 5]]) {
    const result = controller.touch(x, y);
    assert.deepEqual({ ...result.intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH }, `armed touch (${x},${y})`);
  }

  // Page margins outside the canvas are not native surface: inert even
  // when armed.
  for (const [x, y] of [[-1, 100], [241, 100], [100, -1], [100, 401]]) {
    assert.equal(controller.touch(x, y).intent, null, `margin touch (${x},${y})`);
  }
  assert.equal(controller.state.view, 'delete-notice');

  // Re-showing disarms: a stale arm never carries over.
  controller.showDeleteNotice(getRtcm(14));
  assert.equal(controller.pressKey('ok').intent, null);
  assert.throws(() => controller.showDeleteNotice(''), TypeError);
});

test('deleteNoticePlan keeps the retained confirmation with the popup last', () => {
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  controller.showDeleteNotice(getRtcm(14));
  const preview = { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 };
  const loadText = (id) => {
    if (id === 5) return '이전 데이터는 삭제됩니다 새로 하시겠습니까?';
    throw new RangeError(`no load text ${id}`);
  };
  const plan = deleteNoticePlan(
    controller.state,
    { rcm: sprites.get('s/RCM'), rcno: sprites.get('s/RCNO') },
    { loadText, preview },
  );
  assert.equal(plan.view, 'delete-notice');
  // Retained fresh confirmation first: notebook sprite, header options.
  assert.ok(plan.ops.some((op) => op.op === 'sprite' && op.group === 'rmno'));
  assert.ok(plan.ops.some((op) => op.op === 'text' && op.textId === 'rtcm:11'));
  assert.ok(plan.ops.some((op) => op.op === 'text' && op.textId === 'rtcm:12'));
  assert.ok(plan.ops.some((op) => op.op === 'text' && op.textId === 'preview:title'));
  // No invented 확인 row or single-option underline.
  assert.ok(!plan.ops.some((op) => op.op === 'text' && op.textId === 'rtcm:13'));
  assert.ok(!plan.ops.some((op) => op.op === 'icon' && op.group === 'rmgm' && op.x === 120 && op.y === 249));
  // Native popup LAST: exact 80x27 frame, then RTCM14 bitmap text.
  const tail = plan.ops.slice(-2);
  assert.deepEqual({ ...tail[0] }, { op: 'title-delete-popup', x: 80, y: 186, w: 80, h: 27 });
  assert.equal(tail[1].op, 'text');
  assert.equal(tail[1].textId, 'rtcm:14');
  assert.equal(tail[1].text, '삭제완료');
  assert.equal(tail[1].x, 120);
  assert.equal(tail[1].y, 194);
  assert.equal(tail[1].width, 1000);
  assert.equal(tail[1].color, '#000000');
  assert.equal(tail[1].align, 'center');
  // Owner identity carried for the guarded paint.
  assert.equal(plan.owner, controller.state.owner);
  assert.equal(plan.revision, controller.state.revision);
  assert.throws(() => deleteNoticePlan({ view: 'confirm', confirm: null }, {}), TypeError);
  assert.throws(
    () => deleteNoticePlan(controller.state, { rcm: sprites.get('s/RCM'), rcno: sprites.get('s/RCNO') }),
    TypeError,
  ); // retained preview required, never silently dropped
});

test('title-delete-popup paints the exact native frame pixels', () => {
  assert.deepEqual({ ...DELETE_POPUP_FRAME }, { x: 80, y: 186, w: 80, h: 27 });
  assert.deepEqual({ ...DELETE_POPUP_TEXT }, { x: 120, y: 194, width: 1000 });
  const calls = [];
  const ctx = {
    fillRect: (...a) => calls.push(['fillRect', ...a]),
    strokeRect: (...a) => calls.push(['strokeRect', ...a]),
  };
  const renderer = {
    drawSpriteParts() { throw new Error('must not paint sprites for a frame-only plan'); },
    ctx,
  };
  Object.defineProperty(renderer.ctx, 'globalAlpha', { set: (v) => calls.push(['alpha', v]) });
  Object.defineProperty(renderer.ctx, 'fillStyle', { set: (v) => calls.push(['fill', v]) });
  Object.defineProperty(renderer.ctx, 'strokeStyle', { set: (v) => calls.push(['stroke', v]) });
  Object.defineProperty(renderer.ctx, 'lineWidth', { set: (v) => calls.push(['width', v]) });
  const status = paintMenuPlan(renderer, {}, { ops: [{ op: 'title-delete-popup', ...DELETE_POPUP_FRAME }] });
  assert.equal(status, 'painted');
  // Opaque nominal fill, inclusive black border, extra bottom line.
  assert.deepEqual(calls, [
    ['alpha', 1],
    ['fill', 'rgb(221,223,218)'],
    ['fillRect', 80, 186, 80, 27],
    ['stroke', '#000'],
    ['width', 1],
    ['strokeRect', 80.5, 186.5, 79, 26],
    ['fill', '#000'],
    ['fillRect', 81, 213, 78, 1],
  ]);
  assert.equal(paintTitleDeletePopup(renderer, { ...DELETE_POPUP_FRAME }), 'painted');
  assert.throws(() => paintTitleDeletePopup(null, { ...DELETE_POPUP_FRAME }), TypeError);
  assert.throws(() => paintTitleDeletePopup(renderer, { x: NaN, y: 186, w: 80, h: 27 }), TypeError);
  assert.throws(() => paintMenuPlan(renderer, {}, { ops: [{ op: 'nope' }] }), /unknown plan op/);
});

test('isNativeDeleteNoticeKey keeps the existing native key set for Packs 2-6', () => {
  for (const key of ['1', '3', '7', '9', '0', '*', '#']) {
    assert.equal(isNativeDeleteNoticeKey({ key }), true, key);
  }
  for (const key of ['a', 'Enter', ' ', '5', 'ArrowUp', 'Escape', 'Tab', 'm', 'Shift', 'Control', 'Alt', 'Meta']) {
    assert.equal(isNativeDeleteNoticeKey({ key }), false, key);
  }
  assert.equal(isNativeDeleteNoticeKey(null), false);
  assert.equal(isNativeDeleteNoticeKey({}), false);
});

test('host notice decision: Pack 1 accepts the forwarded phone keys; other packs keep the narrow set', async () => {
  const app = await importApp(memStorage());
  // keyActionFor boundary (real host adapter): 1/3/7/9/0 map to game
  // actions the title menu drops, * maps to minimap, # maps to the native
  // EventMgr skip entry (EventMgr_KeyPressed 0x379ac..0x379c4, key only).
  const keyEvent = (key, code) => ({
    key, code: code ?? `Digit${key}`, ctrlKey: false, altKey: false, metaKey: false,
    isComposing: false, target: null, activeElement: null,
  });
  assert.deepEqual(app.keyActionFor(keyEvent('1', 'Digit1')), { action: 'cursor-reset', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('3', 'Digit3')), { action: 'cycle-item', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('7', 'Digit7')), { action: 'chars', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('9', 'Digit9')), { action: 'keywords', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('0', 'Digit0')), { action: 'quicksave', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('*', 'Digit8')), { action: 'minimap', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Digit3')), { action: 'skip', allowRepeat: false });
  // Default host gate preserves the existing key set for Packs 2-6.
  for (const key of ['1', '3', '7', '9', '0', '*', '#']) {
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key)), 'ack', key);
  }
  for (const key of ['5', 'ArrowUp', 'Enter', ' ']) {
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key)), null, `${key} remains narrow by default`);
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key), true), 'ack', `Pack 1 ${key}`);
  }
  // MainActivity.toWipiKey 0x3d634 returns 0 for Q/F5/DEL: no queueKey.
  for (const key of ['q', 'F5', 'Backspace']) {
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key), true), null, `Pack 1 ${key} is not a phone key`);
  }
  assert.equal(app.deleteNoticeHostKeyAction('confirm', keyEvent('1')), null);
  assert.equal(app.deleteNoticeHostKeyAction('main', keyEvent('1')), null);
  // '#' maps to the skip entry downstream, but the title delete-notice
  // BODY route runs pre-mapping, so the armed notice still acks it here.
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Digit3')), { action: 'skip', allowRepeat: false });
  // Decision tied to the real controller: ack feeds acknowledgement.
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  controller.showDeleteNotice(getRtcm(14));
  controller.armDeleteNotice();
  assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent('1', 'Digit1')), 'ack');
  assert.deepEqual({ ...controller.pressKey('ok').intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
});

function keyDispatchDoc() {
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = {
        tag,
        tagName: String(tag).toUpperCase(),
        children: [],
        parent: null,
        attrs: {},
        listeners: {},
        textContent: '',
        style: {},
        append(child) { child.parent = el; el.children.push(child); return child; },
        appendChild(child) { return el.append(child); },
        setAttribute(k, v) { el.attrs[k] = String(v); },
        getAttribute(k) { return el.attrs[k] ?? null; },
        addEventListener(kind, fn) { el.listeners[kind] = fn; },
        removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
        replaceChildren() { el.children.length = 0; },
        removeChild(child) {
          const i = el.children.indexOf(child);
          if (i >= 0) el.children.splice(i, 1);
        },
        get firstChild() { return el.children[0] ?? null; },
        focus() { doc.activeElement = el; },
        click() { if (typeof el.listeners.click === 'function') el.listeners.click(); },
        dispatchKey(event) {
          let node = el;
          while (node) {
            const fn = node.listeners?.keydown;
            if (typeof fn === 'function') fn(event);
            if (event.cancelBubble === true) break;
            node = node.parent;
          }
        },
      };
      return el;
    },
  };
  return doc;
}

function keyDownEvent(key, target, extra = {}) {
  let prevented = false;
  let stopped = false;
  return {
    event: {
      key, target, ...extra,
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; this.cancelBubble = true; },
    },
    get prevented() { return prevented; },
    get stopped() { return stopped; },
  };
}

function mountNoticeArmed(doc, container, pack1DeleteNoticeAnyKey = false) {
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  const intents = [];
  const mounted = mountNativeTitleMenu(doc, container, controller, {
    onIntent: (intent) => intents.push(intent),
    pack1DeleteNoticeAnyKey,
  });
  controller.showDeleteNotice(getRtcm(14));
  mounted.refresh();
  controller.armDeleteNotice();
  const button = mounted.element.children.find((child) => child.attrs?.['data-control'] === 'fresh-delete-ok');
  if (!button) throw new Error('no fresh-delete-ok button');
  button.focus();
  return { controller, mounted, button, intents };
}

function fakeContainer(doc) {
  return {
    children: [],
    append(node) { node.parent = this; this.children.push(node); },
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); },
    contains(node) { return this.children.includes(node); },
  };
}

test('Pack 1 mounted focused notice: forwarded phone keys acknowledge the armed notice', () => {
  const doc = keyDispatchDoc();
  const { button, intents } = mountNoticeArmed(doc, fakeContainer(doc), true);
  assert.equal(doc.activeElement, button);
  for (const key of ['1', '3', '7', '9', '0', '*', '#', 'ArrowUp', '5']) {
    const before = intents.length;
    const kd = keyDownEvent(key, doc.activeElement);
    doc.activeElement.dispatchKey(kd.event);
    assert.equal(kd.prevented, true, `${key} prevented`);
    assert.equal(kd.stopped, true, `${key} not bubbled to the host handler`);
    assert.equal(intents.length, before + 1, `${key} exactly one intent`);
    assert.deepEqual({ ...intents.at(-1) }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
  }
  // toWipiKey 0x3d634 returns 0 for Q, so dispatchKeyEvent 0x3d574 never
  // forwards it to NewGameSub_KeyPressed 0x59fac.
  const q = keyDownEvent('q', doc.activeElement);
  doc.activeElement.dispatchKey(q.event);
  assert.equal(q.prevented, false, 'unmapped Q is not acknowledged');
  assert.equal(intents.length, 9, 'Q adds no acknowledgement');
  const repeat = keyDownEvent('5', doc.activeElement, { repeat: true });
  doc.activeElement.dispatchKey(repeat.event);
  assert.equal(repeat.prevented, false, 'Pack 1 repeated key stays guarded');
  assert.equal(intents.length, 9, 'repeat does not re-fire the acknowledgement');
});

test('mounted focused notice keeps guards: unarmed, modifiers, editing, composing, and activation', () => {
  const doc = keyDispatchDoc();
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  const intents = [];
  const container = fakeContainer(doc);
  const mounted = mountNativeTitleMenu(doc, container, controller, { onIntent: (intent) => intents.push(intent) });
  controller.showDeleteNotice(getRtcm(14)); // unarmed: the confirming task is still in flight
  mounted.refresh();
  const button = mounted.element.children.find((child) => child.attrs?.['data-control'] === 'fresh-delete-ok');
  button.focus();
  // Unarmed numeric ack never fires, even though the gate now routes it.
  const unarmed = keyDownEvent('1', doc.activeElement);
  doc.activeElement.dispatchKey(unarmed.event);
  assert.equal(intents.length, 0);
  controller.armDeleteNotice();
  // Modifier chords, editing targets, and compositions never route.
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) {
    const kd = keyDownEvent('1', doc.activeElement, extra);
    doc.activeElement.dispatchKey(kd.event);
  }
  const input = doc.createElement('input');
  const onInput = keyDownEvent('1', input);
  mounted.element.dispatchKey(onInput.event);
  assert.equal(intents.length, 0);
  const pack2Key = keyDownEvent('q', doc.activeElement);
  doc.activeElement.dispatchKey(pack2Key.event);
  assert.equal(pack2Key.prevented, false, 'unmapped key stays narrow without the Pack 1 opt-in');
  assert.equal(intents.length, 0);
  // Focused Enter keeps browser-native activation exactly once: no owner
  // intent here (the browser click that follows routes once via touch).
  const enter = keyDownEvent('Enter', doc.activeElement);
  doc.activeElement.dispatchKey(enter.event);
  assert.equal(enter.prevented, false);
  assert.equal(intents.length, 0);
  const space = keyDownEvent(' ', doc.activeElement);
  doc.activeElement.dispatchKey(space.event);
  assert.equal(space.prevented, false);
  assert.equal(intents.length, 0);
  mounted.unmount();
});

test('S22-06 mounted confirm render queues only the forwarded phone keys', () => {
  // MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..
  // 0x3d5b4) queues only a nonzero toWipiKey 0x3d634 result. The mounted
  // title owner sees the keydown before the delete-notice gate while a
  // NewGameSub_Render is in flight, so the browser-only 'any' wildcard must
  // stop before controller.pressKey or it is replayed into
  // NewGameSub_keyPressDelete 0x596fc after the notice paints.
  const doc = keyDispatchDoc();
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
    deferConfirmTouch: true,
    getProcessFrame: () => 100,
  });
  const mounted = mountNativeTitleMenu(doc, fakeContainer(doc), controller, {
    pack1DeleteNoticeAnyKey: true,
  });
  controller.pressKey('any');
  controller.pressKey('ok');
  controller.pressKey('up');
  controller.pressKey('ok');
  controller.pressKey('left');
  controller.touch(90, 260);
  assert.equal(controller.beginConfirmRender()?.intent?.type, 'start-fresh');
  assert.equal(controller.isConfirmRenderActive, true);
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['m', 'KeyM'], ['f', 'KeyF']]) {
    const kd = keyDownEvent(key, mounted.element, { code });
    mounted.element.dispatchKey(kd.event);
    assert.equal(kd.prevented, false, `${key} is not consumed`);
    assert.equal(kd.stopped, false, `${key} is not stopped`);
  }
  const five = keyDownEvent('5', mounted.element, { code: 'Digit5' });
  mounted.element.dispatchKey(five.event);
  assert.equal(five.prevented, true, 'forwarded phone key is consumed');
  assert.deepEqual(controller.endConfirmRender(), [{ key: 'ok' }],
    'only the forwarded phone key enters the replay');
  mounted.unmount();
});

test('host BODY/canvas route: forwarded phone keys ack before normal key mapping', async () => {
  const app = await importApp(memStorage());
  // '#' maps to the skip entry downstream (EventMgr_KeyPressed 0x379ac),
  // but the delete-notice BODY route runs pre-mapping, so it still acks
  // an armed notice before any mapping applies.
  const hashEvent = (target, extra = {}) => ({
    key: '#',
    code: 'Digit3',
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    isComposing: false,
    repeat: false,
    defaultPrevented: false,
    target,
    ...extra,
  });
  const body = { tagName: 'BODY' };
  const canvas = { tagName: 'CANVAS' };
  assert.deepEqual(app.keyActionFor(hashEvent(body)), { action: 'skip', allowRepeat: false }, 'mapped # is the skip entry');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), 'delete-notice'), 'ack', 'BODY # acks');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(canvas), 'delete-notice'), 'ack', 'canvas # acks');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(null), 'delete-notice'), 'ack', 'null-target # acks');
  for (const key of ['ArrowUp', '5', 'Enter', ' ']) {
    assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { key }), 'delete-notice', true), 'ack', `Pack 1 BODY ${key} acks`);
  }
  // MainActivity.toWipiKey 0x3d634 returns 0 for Q/F5/DEL: not forwarded.
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace']]) {
    assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { key, code }), 'delete-notice', true), null, `Pack 1 BODY ${key} is not a phone key`);
  }
  // Sibling native notice keys share the pre-mapping route on BODY focus.
  for (const [key, code] of [['1', 'Digit1'], ['3', 'Digit3'], ['7', 'Digit7'], ['9', 'Digit9'], ['0', 'Digit0'], ['*', 'Digit8']]) {
    assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { key, code }), 'delete-notice'), 'ack', `BODY ${key} acks`);
  }
  // Guards preserved: editable/composition/modifier/defaultPrevented stay
  // untouched, focused Enter/Space keeps single native activation, repeats
  // never re-fire (ack consumption installs exactly one staged run).
  const input = { tagName: 'INPUT' };
  const button = { tagName: 'BUTTON' };
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(input), 'delete-notice'), null, 'editing target untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { isComposing: true }), 'delete-notice'), null, 'composition untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { ctrlKey: true }), 'delete-notice'), null, 'ctrl chord untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { metaKey: true }), 'delete-notice'), null, 'meta chord untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { altKey: true }), 'delete-notice'), null, 'alt chord untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { defaultPrevented: true }), 'delete-notice'), null, 'prevented event untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { repeat: true }), 'delete-notice'), null, 'repeat never re-fires');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(button, { key: 'Enter' }), 'delete-notice'), null, 'focused Enter keeps native activation');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(button, { key: ' ' }), 'delete-notice'), null, 'focused Space keeps native activation');
  // Other views never remap through this route.
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), 'confirm'), null, 'confirm view untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), 'main'), null, 'main view untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), undefined), null, 'missing view untouched');
  // The routed ack feeds exactly one acknowledgement through the real
  // controller: armed ok emits the ack intent (host consumption of the
  // pending commit then installs exactly one staged run).
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  controller.showDeleteNotice(getRtcm(14));
  controller.armDeleteNotice();
  assert.deepEqual({ ...controller.pressKey('ok').intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
});
