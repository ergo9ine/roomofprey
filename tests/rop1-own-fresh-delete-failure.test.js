import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hostContext } from './helpers/s07-host.js';
import { GameSession } from '../src/game/vm.js';
import { createProfile } from '../src/storage/profile.js';
import { saveGame, slotKey } from '../src/storage/saves.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { planFreshReplacement } from '../src/ui/native-title-transaction.js';
import { deleteNoticePlan } from '../src/render/native-title-menu.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { getLinkedText } from '../src/resources/linked-text.js';

const asset = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const mapsJsonRaw = asset('maps'), spritesJsonRaw = asset('sprites'), manifest = asset('manifest');
const linkedText = asset('linked-text');
const imageDimensions = {};
for (const record of manifest.records.filter(record => record.name?.startsWith('mt/_IMG_M_'))) {
  const image = manifest.images.find(image => image.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice(10))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };
const sprites = { rcm: spritesJsonRaw.sprites.find(s => s.name === 's/RCM'), rcno: spritesJsonRaw.sprites.find(s => s.name === 's/RCNO') };

function fixture({ fail = true, packId = 1 } = {}) {
  const data = new Map(), starts = [], notices = [];
  let deletes = 0, token = 7;
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => { deletes++; if (fail) throw Error('remove denied'); data.delete(key); } };
  const profile = createProfile();
  const previous = new GameSession({ mapsJson: mapsJsonRaw, spritesJson: spritesJsonRaw, imageDimensions, profile });
  previous.startNewGame({ route: 0 });
  for (let steps = 0; previous.snapshot().wait !== null; steps++) {
    assert.ok(steps < 1000, 'shipped opening reaches a saveable idle room');
    const wait = previous.snapshot().wait;
    if (wait === 'dialogue') previous.advanceDialogue();
    else if (wait === 'popup') previous.dismissPopup();
    else if (wait === 'animation' || wait === 'title') { previous.didRender(); previous.tick(); }
    else previous.tick();
  }
  saveGame(storage, 'manual:0', previous, { fingerprint: 'OWN', mapTitle: 'old checkpoint' });
  deletes = 0; // Ignore the ordinary save's legacy-slot cleanup.
  const key = slotKey('manual:0'), raw = storage.getItem(key);
  const frozen = { slot: 'manual:0', raw, preview: { mapTitle: 'old checkpoint', playtime: '', route: 0 } };
  const menu = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: frozen.preview, deferConfirmTouch: true });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok'); menu.pressKey('up'); menu.pressKey('ok'); menu.pressKey('left');
  assert.equal(menu.state.view, 'confirm'); assert.equal(menu.state.confirm.sel, 0);
  class ObservedSession extends GameSession {
    startNewGame(options) { starts.push({ ...options }); return super.startNewGame(options); }
  }
  const c = hostContext(['titleFreshFlow', 'commitPendingFreshCommit'], {
    GAME_PACK: { id: packId }, titleMenu: menu, titleCheckpoint: frozen, pendingFreshCommit: null, deletedCheckpointPreview: null,
    planFreshReplacement, localStorage: storage, fingerprint: 'OWN', GameSession: ObservedSession,
    trackNativeNotebookColor: value => value, currentProfile: () => profile,
    mapsJsonRaw, spritesJsonRaw, imageDimensions, characterData: null, nativeUseDataForSession: () => undefined,
    getRtcm, notify: text => notices.push(text), refreshTitleMount() {}, syncChrome() {}, requestTitlePaint() {},
    buildTitleMenu() { throw Error('unexpected refresh'); }, session: null, screen: 'title', request: token,
    gate: { issue: () => ++token, isCurrent: value => value === token },
    portraits: { reset() {} }, placedSprites: { reset() {} }, stopTimer() {}, destroyMinigame() {},
    closeNativeMenuSilent() {}, closeTitleMenuSilent: () => { c.titleMenu = null; },
    destroyTerminalPresentations() {}, closeRankingOverlay() {}, closeExitOverlay() {},
    minimapController: { forceClose() {} }, terminalOccurrence: 0,
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {}, dialogueKeyOf: () => null, INSPECT: false,
    pauseWithBoundary: error => { throw error; },
  });
  return { c, menu, frozen, storage, key, raw, starts, notices, get deletes() { return deletes; } };
}

// NewGameSub_KeyPressed 0x5a1a8..0x5a1d4 installs bank1/id14,width80
// before UM_FileDelete0x5e5d4 and ignores the result. ROP1-B11 changes
// only failure text. setFramePopupList0x5165c centers80x(19*1+8);
// drawPopupMsg0x51b00 draws text at frameY+8.
test('ROP1-B11: deletion failure uses the native popup geometry and retains old checkpoint bytes', async () => {
  const plans = [];
  for (const fail of [false, true]) {
    const h = fixture({ fail });
    await h.c.titleFreshFlow({ replacesCheckpoint: true, deleteNotice: getRtcm(14) }, { deferNoticeArm: true });
    assert.equal(h.menu.state.view, 'delete-notice');
    assert.equal(h.menu.state.confirm.text, fail ? '이전 저장을 지우지 못했습니다' : getRtcm(14));
    assert.equal(h.storage.getItem(h.key), fail ? h.raw : null);
    assert.equal(h.deletes, fail ? 1 : 4, 'successful legacy-slot cleanup is unchanged; denied deletion stops immediately');
    assert.equal(h.c.session, null, 'preparing the fresh route cannot publish it before acknowledgement');
    assert.ok(h.c.pendingFreshCommit.stagedSession instanceof GameSession);
    assert.equal(h.c.pendingFreshCommit.stagedSession.snapshot().mapId, 105);
    const p = deleteNoticePlan(h.menu.state, sprites, { preview: h.frozen.preview, loadText: id => getLinkedText(linkedText, 'load', id) });
    assert.deepEqual(p.ops.at(-2), { op: 'title-delete-popup', x: 80, y: 186, w: 80, h: 27 });
    assert.deepEqual([p.ops.at(-1).x, p.ops.at(-1).y], [120, 194]);
    plans.push(p.ops.map(op => op.textId === 'rtcm:14' ? { ...op, text: '<notice>' } : op));
  }
  assert.deepEqual(plans[0], plans[1], 'failure preserves every native draw operation except the approved text');
});

// NewGameSub_keyPressDelete0x59714..0x59728 tests only popup state>1
// and reserves loader6 on the next delivered key/point. LoadFrame_Process
// 0x4d7b0/0x4d868..0x4d884 keeps the fresh route and selects map105.
test('ROP1-B11: one post-popup acknowledgement starts fresh route0/loader6 despite a failed delete', async () => {
  for (const fail of [false, true]) for (const input of ['key', 'touch']) {
    const h = fixture({ fail });
    await h.c.titleFreshFlow({ replacesCheckpoint: true }, { deferNoticeArm: true });
    const staged = h.c.pendingFreshCommit.stagedSession;
    assert.equal(h.menu.pressKey('ok').intent, null, 'the confirming input cannot self-ack an unpresented popup');
    h.menu.commitPaint(h.menu.state);
    let intent;
    if (input === 'key') intent = h.menu.pressKey('left').intent;
    else {
      assert.equal(h.menu.touch(1, 1).intent, null);
      const frame = h.menu.beginConfirmRender(); intent = frame.intent;
      h.menu.commitPaint(frame.state); h.menu.endConfirmRender();
    }
    assert.equal(intent?.type, 'ack-fresh-delete');
    h.c.commitPendingFreshCommit();
    assert.equal(h.c.session, staged); assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.screen, 'game');
    assert.deepEqual(h.starts, [{ route: 0 }, { route: 0, deferLoader: true }]);
    assert.equal(h.c.session.snapshot().wait, 'loader');
    assert.equal(h.c.session.pendingLoader.kind, 6);
    assert.equal(h.c.session.pendingLoader.route, 0);
    assert.equal(h.storage.getItem(h.key), fail ? h.raw : null);
    h.c.commitPendingFreshCommit(); assert.equal(h.starts.length, 2, 'a repeated acknowledgement cannot start twice');
  }
});

test('ROP1-B11: other packs retain failed-delete confirmation and no pending fresh commit', async () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = fixture({ packId });
    await h.c.titleFreshFlow({ replacesCheckpoint: true });
    assert.equal(h.menu.state.view, 'confirm'); assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.session, null); assert.equal(h.storage.getItem(h.key), h.raw);
  }
});
