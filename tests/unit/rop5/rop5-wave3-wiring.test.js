// Wave 3 wiring: Extra asset ids, router soundtrack playback, live RouteMap
// bindRoute/getter + collectionViewOf, Form-59 offline modal geometry,
// finite multi-loop SFX, and live route progress.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ROUTE_WIRING,
  buildRoP5CollectionState,
  buildRoP5ExtraState,
  createRoP5ExtraView,
  rop5ExtraRows,
  ROP5_EXTRA_CLOSE_TICKS,
} from '../../../src/packs/rop5/ui/screens.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import { rop5TitlePlaySfxEl } from '../../../src/packs/rop5/host/boot-title.js';
import { rop5BuildRouteModel } from '../../../src/packs/rop5/host/title-router.js';
import {
  rop5PlayOpenInvenDrawer, rop5PlayCloseInvenDrawer, rop5PlayInvenTouch,
} from '../../../src/packs/rop5/host/boot-play-input.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WIRING_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function makeTables() {
  const strings = [];
  const offsets = new Map();
  let pos = 0;
  const intern = (s) => {
    if (offsets.has(s)) return offsets.get(s);
    const off = pos;
    offsets.set(s, off);
    strings.push(s);
    pos += Buffer.byteLength(s) + 1;
    return off;
  };
  const sheet = (count, stride, fill) => {
    const rows = new Uint8Array(count * stride);
    const dv = new DataView(rows.buffer);
    if (fill) fill(dv, intern);
    return { count, stride, rows };
  };
  const tables = { pool: null, sheets: {} };
  tables.sheets.SET_06 = sheet(6, 0x34);
  tables.sheets.SET_16 = sheet(8, 28);
  tables.sheets.SET_19 = sheet(5, 20);
  tables.sheets.SET_18 = sheet(7, 20);
  tables.sheets.SET_39 = sheet(300, 4);
  tables.sheets.SET_12 = sheet(3, 24, (dv, put) => {
    for (let r = 0; r < 3; r += 1) {
      dv.setUint32(r * 24, put(`엔딩${r}`), true);
      dv.setUint32(r * 24 + 20, put(`엔딩 설명${r}`), true);
    }
  });
  tables.sheets.SET_10 = sheet(3, 12, (dv, put) => {
    for (let r = 0; r < 3; r += 1) {
      dv.setUint32(r * 12, put(`업적${r}`), true);
      dv.setUint32(r * 12 + 8, put(`업적 조건${r}`), true);
    }
  });
  const imgSets = [572, 585, 574];
  tables.sheets.SET_13 = sheet(3, 16, (dv, put) => {
    for (let r = 0; r < 3; r += 1) {
      dv.setUint32(r * 16 + 4, put('스토리'), true);
      dv.setUint32(r * 16 + 8, put(`아트${r}`), true);
      dv.setInt16(r * 16 + 12, imgSets[r], true);
    }
  });
  tables.sheets.SET_11 = sheet(3, 16, (dv, put) => {
    for (let r = 0; r < 3; r += 1) {
      dv.setInt16(r * 16 + 4, r + 1, true);
      dv.setUint32(r * 16 + 8, put(`사운드${r}`), true);
      dv.setUint32(r * 16 + 12, put('BGM'), true);
    }
  });
  // SET_32: 30x48, indices stay inside -1..24 so the -1..24 completion
  // map covers every node (kind-0 head, 24 mains, repeated kind-3 tail).
  tables.sheets.SET_32 = sheet(30, 48, (dv) => {
    for (let r = 0; r < 30; r += 1) {
      const base = r * 48;
      const index = r === 0 ? -1 : (r <= 24 ? r - 1 : 24);
      const kind = r === 0 ? 0 : (r <= 24 ? 1 : 3);
      dv.setInt16(base + 0, index, true);
      dv.setUint8(base + 2, kind);
    }
  });
  const pool = new Uint8Array(pos);
  let at = 0;
  for (const s of strings) {
    pool.set(new TextEncoder().encode(s), at);
    at += Buffer.byteLength(s) + 1;
  }
  tables.pool = pool;
  return tables;
}

function wiringForm(wiring, rects = {}, width = 960, height = 640) {
  const maxReg = Math.max(...wiring.map((w) => w.reg));
  const regOrder = Array.from({ length: maxReg + 1 }, () => ({
    kind: 1, idWord: 1, x: 0, y: 0, w: 0, h: 0, children: [], tail: null,
  }));
  for (const row of wiring) {
    const r = rects[row.panel] ?? { x: 0, y: 0, w: 0, h: 0 };
    regOrder[row.reg] = {
      kind: 1, idWord: 1, x: r.x, y: r.y, w: r.w, h: r.h, children: [], tail: null,
    };
  }
  return { header: { w: width, h: height }, regOrder, children: regOrder };
}

const ROUTE_RECTS = {
  ReflashBtn: { x: 0, y: 280, w: 128, h: 80 },
  FriendBtn: { x: 397, y: 530, w: 190, h: 110 },
  FilmBuyBtn: { x: 323, y: 0, w: 248, h: 56 },
  TokenBuyBtn: { x: 596, y: 0, w: 174, h: 56 },
  CashBuyBtn: { x: 799, y: 0, w: 156, h: 56 },
  OptionBtn: { x: 828, y: 435, w: 132, h: 79 },
  ShopBtn: { x: 845, y: 514, w: 115, h: 126 },
  CollectionBtn: { x: 0, y: 435, w: 132, h: 79 },
  ExtraBtn: { x: 0, y: 514, w: 131, h: 126 },
  InvitationBtn: { x: 211, y: 530, w: 190, h: 110 },
  GiftBoxBtn: { x: 584, y: 530, w: 190, h: 110 },
  CPI_Icon: { x: 832, y: 52, w: 128, h: 92 },
};

function makeForms() {
  return { 43: wiringForm(ROUTE_WIRING, ROUTE_RECTS) };
}

function tap(router, rect) {
  const x = rect.x + Math.max(1, Math.floor(rect.w / 2));
  const y = rect.y + Math.max(1, Math.floor(rect.h / 2));
  router.press(x, y);
  return router.release(x, y);
}

function rowOf(router, screen, panel) {
  return (router.rowsOf(screen) ?? []).find((r) => r.panel === panel) ?? null;
}

function extraViewFor(state, activeCategory) {
  return createRoP5ExtraView(state, { pageSize: 5, activeCategory });
}

test('wave3-wiring 1: Extra state extracts bgmId/imgSet and rows never leak locked ids', () => {
  const tables = makeTables();
  const open = buildRoP5ExtraState(tables, true);
  const soundtrack = open.categories[3];
  const artwork = open.categories[2];
  assert.deepEqual(soundtrack.items.map((i) => i.bgmId), [1, 2, 3]);
  assert.deepEqual(artwork.items.map((i) => i.imgSet), [572, 585, 574]);
  assert.deepEqual(artwork.items.map((i) => i.artwork.imgSet), [572, 585, 574]);

  const openSoundRows = rop5ExtraRows(extraViewFor(open, 3), 960, 640).filter((r) => r.kind === 'item');
  assert.deepEqual(openSoundRows.map((r) => r.bgmId), [1, 2, 3]);
  const openArtRows = rop5ExtraRows(extraViewFor(open, 2), 960, 640).filter((r) => r.kind === 'item');
  assert.deepEqual(openArtRows.map((r) => r.imgSet), [572, 585, 574]);

  const locked = buildRoP5ExtraState(tables, false);
  const lockedSoundRows = rop5ExtraRows(extraViewFor(locked, 3), 960, 640).filter((r) => r.kind === 'item');
  assert.ok(lockedSoundRows.length > 0);
  assert.ok(lockedSoundRows.every((r) => r.bgmId === null && r.imgSet === null));
  const lockedArtRows = rop5ExtraRows(extraViewFor(locked, 2), 960, 640).filter((r) => r.kind === 'item');
  assert.ok(lockedArtRows.every((r) => r.imgSet === null && r.bgmId === null));
});

test('wave3-wiring 2: Form 48 hub -> Form 52 soundtrack selection plays BGM and logs extra-bgm', () => {
  const tables = makeTables();
  const bgmCalls = [];
  const router = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
    extra: buildRoP5ExtraState(tables, true),
    audio: { playBgmBySheetId: (id) => bgmCalls.push(id) },
  });
  assert.equal(router.open('extra', { origin: 'route' }).opened, true);
  const hubRows = router.rowsOf('extra') ?? [];
  assert.ok(hubRows.some((r) => r.kind === 'medallion' && r.category === 3), 'soundtrack medallion exists on hub');
  assert.ok(hubRows.some((r) => r.kind === 'cancel'), 'hub close row exists');
  assert.ok(hubRows.every((r) => r.kind !== 'tab' && r.kind !== 'item'), 'Form 48 hub has no SoundTrack items yet');
  const medallion = hubRows.find((r) => r.kind === 'medallion' && r.category === 3);
  tap(router, medallion.rect);
  for (let i = 0; i < ROP5_EXTRA_CLOSE_TICKS - 1; i += 1) router.tick();
  assert.ok(
    (router.rowsOf('extra') ?? []).some((r) => r.kind === 'medallion'),
    'hub medallions remain while the 9-tick close transition runs',
  );
  router.tick();
  assert.ok(
    !(router.rowsOf('extra') ?? []).some((r) => r.kind === 'medallion'),
    'medallion opens the Form 52 soundtrack page',
  );
  const hubLog = router.logOf();
  assert.ok(hubLog.some((e) => e.fx === 'extra-category' && e.category === 3), 'extra-category log record');
  assert.ok(hubLog.some((e) => e.fx === 'extra-page-open' && e.formId === 52), 'Form 52 page-open log record');
  const item = (router.rowsOf('extra') ?? []).find((r) => r.kind === 'item' && r.id === 0);
  assert.ok(item, 'first soundtrack item row exists');
  assert.equal(item.unlocked, true);
  assert.equal(item.bgmId, 1);
  tap(router, item.rect);
  assert.deepEqual(bgmCalls, [1]);
  const log = router.logOf();
  assert.ok(log.some((e) => e.fx === 'extra-bgm' && e.bgmId === 1), 'extra-bgm log record');
  assert.ok(log.some((e) => e.fx === 'extra-bgm' && e.bgmId === 1 && e.index === 0));
  assert.ok(log.some((e) => e.fx === 'extra-select' && e.category === 3 && e.index === 0));
});

test('wave3-wiring 3: route getter + bindRoute refresh rows and collectionViewOf returns view', () => {
  const tables = makeTables();
  const modelZero = rop5BuildRouteModel(tables);
  const modelCleared = rop5BuildRouteModel(tables, { cleared: [0, 1] });
  assert.ok(modelZero, 'zero model builds');
  assert.ok(modelCleared, 'cleared model builds');
  let current = modelZero;
  const router = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
    route: () => current,
  });
  assert.equal(router.open('route').opened, true);
  const nodeRow = (idx) => (router.rowsOf('route') ?? []).find((r) => r.kind === 'route-node' && r.nodeIndex === idx);
  assert.equal(nodeRow(0)?.completion, 0);
  current = modelCleared;
  router.bindRoute(() => current);
  assert.equal(nodeRow(0)?.completion, 100);
  assert.equal(nodeRow(1)?.completion, 100);
  assert.equal(nodeRow(2)?.completion, 0);
  router.bindRoute(modelZero);
  assert.equal(nodeRow(0)?.completion, 0);

  const collRouter = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
    collection: buildRoP5CollectionState(tables, true),
  });
  assert.equal(collRouter.collectionViewOf(), null);
  assert.equal(collRouter.open('collection', { origin: 'route' }).opened, true);
  const view = collRouter.collectionViewOf();
  assert.ok(view, 'active collection view returned');
  assert.equal(view.pageSize, 5);
  assert.ok(view.state?.items, 'collection view carries state');
});

test('wave3-wiring 4: offline shop/invitation expose Form-59 geometry and both buttons close to route', () => {
  const tables = makeTables();
  for (const screen of ['shop', 'invitation']) {
    for (const panel of ['CancelBtn', 'pnlTouch_CloseBtn']) {
      const router = createRoP5FormRouter({
        forms: makeForms(),
        surface: { width: 960, height: 640 },
        tables,
      });
      assert.equal(router.open(screen, { origin: 'route' }).opened, true, `${screen} opens`);
      assert.deepEqual({ ...rowOf(router, screen, 'pnlCard').rect }, { x: 251, y: 116, w: 457, h: 391 });
      const closeRect = { x: 830, y: 0, w: 130, h: 130 };
      assert.deepEqual({ ...rowOf(router, screen, 'CancelBtn').rect }, closeRect, `${screen} CancelBtn Form-59 close rect`);
      assert.deepEqual({ ...rowOf(router, screen, 'pnlTouch_CloseBtn').rect }, closeRect, `${screen} pnlTouch_CloseBtn Form-59 close rect`);
      tap(router, rowOf(router, screen, panel).rect);
      const stack = router.stackOf().map((f) => f.screen);
      assert.ok(!stack.includes(screen), `${panel} closes ${screen}`);
      assert.ok(stack.includes('route'), `${panel} returns to route`);
    }
  }
  // Escape takes the same offline close path.
  const escRouter = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
  });
  assert.equal(escRouter.open('shop', { origin: 'route' }).opened, true);
  escRouter.escape();
  assert.ok(!escRouter.stackOf().map((f) => f.screen).includes('shop'));
  assert.ok(escRouter.stackOf().map((f) => f.screen).includes('route'));
});

test('wave3-wiring 5: rop5TitlePlaySfxEl loop:3 replays twice before ended and release', () => {
  const dispatched = [];
  const released = [];
  const tryPlayed = [];
  const rt = {
    fxEls: new Map(),
    elements: new Map(),
    sfxSeq: 0,
    sfxLog: [],
    mutedState: false,
    createAudioElement() {
      return {
        loop: false, volume: 0, src: '', muted: false, currentTime: 99,
        playCount: 0, onended: null, onerror: null,
        play() { this.playCount += 1; },
      };
    },
    playGain: () => 0.5,
    dispatchAudio: (ev) => { dispatched.push(ev); },
    tryPlayEl: (el) => { tryPlayed.push(el); },
    releaseAudioEl: (el) => { released.push(el); },
    rop5StopAndReleaseFxEntry(fxEls, elements, ch, release) {
      const entry = fxEls.get(ch);
      if (!entry) return;
      fxEls.delete(ch);
      elements.delete(entry.key);
      release(entry.el);
    },
  };
  rop5TitlePlaySfxEl(rt, { ch: 0, bus: 1, id: 7, loop: 3 }, true, 'sfx.wav', 'sfx.wav');
  const entry = rt.fxEls.get(0);
  assert.ok(entry, 'fx element registered');
  const el = entry.el;
  assert.equal(el.loop, false);
  assert.equal(el.playCount, 1);

  el.currentTime = 5;
  el.onended();
  assert.equal(tryPlayed.length, 1);
  assert.equal(el.currentTime, 0);
  assert.equal(dispatched.length, 0);
  assert.equal(rt.fxEls.get(0)?.el, el);

  el.currentTime = 7;
  el.onended();
  assert.equal(tryPlayed.length, 2);
  assert.equal(el.currentTime, 0);
  assert.equal(dispatched.length, 0);
  assert.equal(rt.fxEls.get(0)?.el, el);

  el.onended();
  assert.deepEqual(dispatched, [{ k: 'ended', bus: 1, ch: 0 }]);
  assert.equal(rt.fxEls.has(0), false);
  assert.ok(released.includes(el));
});

test('wave3-wiring 6: rop5BuildRouteModel cleared sets completion and zero-arg preserves behavior', () => {
  const tables = makeTables();
  const zero = rop5BuildRouteModel(tables);
  assert.ok(zero, 'zero-arg model builds');
  assert.equal(zero.nodes.length, 30);
  assert.ok(zero.nodes.every((n) => n.completion === 0));

  const cleared = rop5BuildRouteModel(tables, { cleared: [0, 1] });
  assert.ok(cleared, 'cleared model builds');
  assert.equal(cleared.nodes.length, 30);
  const byIndex = (model, idx) => model.nodes.find((n) => n.index === idx);
  assert.equal(byIndex(cleared, 0).completion, 100);
  assert.equal(byIndex(cleared, 1).completion, 100);
  assert.equal(byIndex(cleared, 2).completion, 0);
  assert.equal(byIndex(cleared, -1).completion, 0);
  assert.equal(byIndex(zero, 0).completion, 0);

  const clearedSet = rop5BuildRouteModel(tables, { cleared: new Set([0, 1]) });
  assert.equal(byIndex(clearedSet, 1).completion, 100);

  const withCompletion = rop5BuildRouteModel(tables, { completion: { 0: 55, 1: 66 }, curChapter: 3 });
  assert.equal(byIndex(withCompletion, 0).completion, 55);
  assert.equal(byIndex(withCompletion, 1).completion, 66);
});

test('m2-p5: ending replay tap dispatches replay-start and refuses an unproven node by name', () => {
  const tables = makeTables();
  const router = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
    extra: buildRoP5ExtraState(tables, true),
  });
  assert.equal(router.open('extra', { origin: 'route' }).opened, true);
  const medallion = (router.rowsOf('extra') ?? []).find((r) => r.kind === 'medallion' && r.category === 0);
  assert.ok(medallion, 'ending medallion exists on the hub');
  tap(router, medallion.rect);
  for (let i = 0; i < ROP5_EXTRA_CLOSE_TICKS; i += 1) router.tick();
  const item = (router.rowsOf('extra') ?? []).find((r) => r.kind === 'item' && r.id === 0);
  assert.ok(item?.unlocked, 'first ending row unlocked');
  tap(router, item.hitRect ?? item.rect);
  const replay = (router.rowsOf('extra') ?? []).find((r) => r.kind === 'replay');
  assert.ok(replay, 'selected ending shows the replay row');
  assert.equal(replay.reg, 26, 'replay row carries the native Form 49 reg');
  tap(router, replay.rect);
  const log = router.logOf();
  assert.ok(log.some((e) => e.fx === 'extra-replay' && e.index === 0), 'extra-replay record kept');
  assert.ok(log.some((e) => e.fx === 'replay-start' && e.index === 0 && e.node === null), 'replay-start dispatched');
  assert.ok(
    log.some((e) => e.fx === 'refusal' && String(e.reason).includes('rop5-extra-replay-node-unproven')),
    'SET_12 carries no chapter field, so the node refuses by name (never guessed)',
  );
  const enterGame = router.takeEnterGame?.() ?? null;
  assert.ok(enterGame, 'host transition published for the session drain');
  assert.equal(enterGame.replayEnding, 0);
  assert.equal(enterGame.runVia, 0x183a10);
});

test('wave3-wiring 7: collection detail reports Form 15 and CancelBtn closes it with sound 36', () => {
  const tables = makeTables();
  const sounds = [];
  const router = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
    collection: buildRoP5CollectionState(tables, (_cat, idx) => idx < 2),
    audio: {
      playUiSound: (id) => { sounds.push(id); },
      playAudioEvent: () => {},
      playBgmBySheetId: () => {},
    },
  });
  assert.equal(router.open('collection', { origin: 'route' }).opened, true);
  const tabRow = (router.rowsOf('collection') ?? []).find((r) => r.panel === 'CategoryTab_1');
  assert.ok(tabRow, 'intro carries the category tab rows');
  tap(router, tabRow.rect);
  for (let i = 0; i < 10; i += 1) router.tick();
  assert.equal(router.collectionViewOf()?.tab, 'case', 'tab switch commits to case files');
  const itemRow = (router.rowsOf('collection') ?? []).find((r) => r.kind === 'item' && r.unlocked);
  assert.ok(itemRow, 'case list carries an unlocked item row');
  tap(router, itemRow.rect);
  assert.equal(router.collectionViewOf()?.tab, 'detail', 'item tap opens the detail reader');
  assert.equal(router.stackOf().at(-1)?.formId, 15, 'detail stack reports the standalone Form 15');
  const cancelRow = (router.rowsOf('collection') ?? []).find((r) => r.kind === 'cancel');
  assert.ok(cancelRow, 'detail carries the cancel row');
  tap(router, cancelRow.rect);
  assert.ok(sounds.includes(36), 'Form 15 CancelBtn plays ui_sound 36');
  assert.ok(
    router.logOf().some((e) => e.fx === 'collection-detail-close' && e.formId === 15),
    'detail close published for Form 15',
  );
  assert.equal(router.collectionViewOf(), null, 'detail cancel closes the collection screen');
  assert.ok(!router.stackOf().some((f) => f.screen === 'collection'), 'collection popped after detail cancel');
});

test('wave3-wiring 8: worldmap opens in entry state and settles at tick 36 with the entry music leg', () => {
  const tables = makeTables();
  const audioCalls = [];
  const router = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
    audio: {
      playUiSound: () => {},
      playAudioEvent: (e) => { audioCalls.push(e.k === 'evtPlaySound' ? `evt:${e.id}` : e.k); },
      playBgmBySheetId: (id) => { audioCalls.push(`bgm:${id}`); },
    },
  });
  const model = {
    entries: [{ loc: 0, mapNo: 0, second: 0, unlocked: true }],
    pins: [{ x: 480, y: 320 }],
    cursor: 0,
  };
  assert.equal(router.vmOpen('worldmap', model).opened, true);
  assert.equal(router.vmViewOf('worldmap')?.state, 1, 'worldmap opens in the entry state');
  for (let i = 0; i < 35; i += 1) router.tick();
  assert.equal(router.vmViewOf('worldmap')?.state, 1, 'still entering before tick 36');
  assert.deepEqual(audioCalls, [], 'no entry music during the fade-in');
  router.tick();
  assert.equal(router.vmViewOf('worldmap')?.state, 0, 'settles to rest at tick 36');
  assert.deepEqual(
    audioCalls,
    ['chStopBgm', 'chStopBgm', 'evt:11', 'chStopBgm', 'bgm:11'],
    'entry settle plays stop/stop/evt11/stop/bgm11 through the audio host',
  );
});

test('wave3-wiring 9: router noteHostForm + host Form 3 drawer toggle emit form lifecycle through onLog', () => {
  const notes = [];
  const router = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    onLog: (entry) => { notes.push(entry); },
  });
  assert.equal(router.noteHostForm(3, true, 'itembut'), true);
  assert.equal(router.noteHostForm(3, false, 'use'), true);
  assert.ok(notes.some((e) => e.fx === 'host-form-open' && e.formId === 3 && e.via === 'itembut'));
  assert.ok(notes.some((e) => e.fx === 'host-form-close' && e.formId === 3 && e.via === 'use'));
  assert.ok(router.logOf().some((e) => e.fx === 'host-form-open' && e.formId === 3));
  // Refusals by name: no record for a non-form id.
  const before = notes.length;
  assert.equal(router.noteHostForm(0, true), false);
  assert.equal(router.noteHostForm(77, true), false);
  assert.equal(router.noteHostForm('3', true), false);
  assert.equal(notes.length, before, 'refused ids publish nothing');

  // Host drawer lane: open (explicit zeroed guest belt snapshot) ->
  // arrow tap (host plays sound 15) -> center use tap closes through
  // the same router lane. Reopen + explicit close round-trips again.
  const tables = parseRoP5Tables(new Uint8Array(
    fs.readFileSync(path.join(WIRING_ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin')),
  ));
  const sounds = [];
  const drawerNotes = [];
  const drawerRouter = createRoP5FormRouter({
    forms: makeForms(),
    surface: { width: 960, height: 640 },
    tables,
    onLog: (entry) => { drawerNotes.push(entry); },
    audio: { playUiSound: (id) => { sounds.push(id); }, playAudioEvent: () => {}, playBgmBySheetId: () => {} },
  });
  const guestBelt = {
    slots: Array.from({ length: 15 }, () => 0),
    imgSets: Array.from({ length: 15 }, () => -1),
    curSlot: 0,
    curItem: 0,
  };
  const rt = {
    item: {
      snapshot: () => ({ slots: Array.from({ length: 15 }, () => -1), imgSets: Array.from({ length: 15 }, () => -1), curSlot: 0, curItem: 0 }),
      setCurSelItemSlotIdx: () => {},
      useSpecificItem: () => {},
      setPassChar: () => {},
    },
    tables,
    surface: { width: 960, height: 640 },
    hudState: { passArt: 'rest' },
    eventLog: [],
    invenDrawer: null,
    invenCapture: null,
    invenForm: null,
    invenFormPromise: null,
    fetchBytes: null,
    mount: null,
    gameSwitch: null,
    audio: { playUiSound: (id) => { sounds.push(id); } },
    router: drawerRouter,
    frozenPlay: (value) => value,
  };
  rt.closeInvenDrawer = (via) => rop5PlayCloseInvenDrawer(rt, via);
  const tapDrawer = (rect) => {
    const x = rect.x + Math.max(1, Math.floor(rect.w / 2));
    const y = rect.y + Math.max(1, Math.floor(rect.h / 2));
    rop5PlayInvenTouch(rt, { phase: 'press', x, y, seq: 1 });
    return rop5PlayInvenTouch(rt, { phase: 'release', x, y, seq: 2 });
  };

  const opened = rop5PlayOpenInvenDrawer(rt, 'itembut', { itemSnapshot: guestBelt });
  assert.equal(opened.status, 'drawer-open');
  assert.equal(rt.invenDrawer?.open, true);
  assert.ok(drawerNotes.some((e) => e.fx === 'host-form-open' && e.formId === 3), 'drawer open notes Form 3');

  const arrowRect = rt.invenDrawer.rects.RArrowTouch ?? rt.invenDrawer.rects.RArrow;
  assert.ok(arrowRect, 'drawer model carries the right-arrow touch rect');
  const arrowHit = tapDrawer(arrowRect);
  assert.equal(arrowHit?.verb, 'inven-select');
  assert.deepEqual(sounds, [15], 'arrow select plays UI sound 15 inside the host');

  const centerRect = rt.invenDrawer.rects.centerTouch ?? rt.invenDrawer.rects.centerItem;
  const centerHit = tapDrawer(centerRect);
  assert.equal(centerHit?.verb, 'inven-use', 'center tap uses the selected item');
  assert.equal(rt.invenDrawer, null, 'use verdict closes the drawer');
  assert.ok(drawerNotes.some((e) => e.fx === 'host-form-close' && e.formId === 3), 'use close notes Form 3');

  assert.equal(rop5PlayOpenInvenDrawer(rt, 'itembut', { itemSnapshot: guestBelt }).status, 'drawer-open');
  assert.equal(rop5PlayCloseInvenDrawer(rt, 'cancel'), true);
  assert.equal(rop5PlayCloseInvenDrawer(rt, 'cancel'), false, 'second close is a no-op');
  assert.equal(
    drawerNotes.filter((e) => e.fx === 'host-form-close' && e.formId === 3).length,
    2,
    'exactly one close note per genuine drawer teardown',
  );
});
