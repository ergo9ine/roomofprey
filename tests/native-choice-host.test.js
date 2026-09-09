/**
 * Native blocking-choice host seam (followup-corrected).
 *
 * Source correction (SOURCE-CORRECTION.md + menu-c-choice-native-entry-
 * contract.md) supersedes the initial task's item-menu reachability
 * inference: src/game/player-actions.js is restored to exact daa bytes,
 * so EVERY facade — world AND menu/item — stays room-idle-guarded during
 * a choice. During unconfirmed phase 9 only the restricted reference
 * notebook (character tab 1 / keyword tab 2) exists, owned by the
 * native-menu choiceRef mode; bag0/options3/quit4 are unreachable.
 *
 * Kept from R1: VM begin/finish seam, compose-no-double, stale/equal-label
 * replacement, 2/3 paths, exactly-once receipts, keyboard/pointer ownership.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import {
  armCombineSlot,
  combineItems,
  disassembleItem,
  inspectAt,
  isRoomIdle,
  openTransferSlot,
  selectUseCharacter,
  useItemOn,
  useTransferredItemOn,
  movePlayerCursor,
} from '../src/game/player-actions.js';
import { createNativeChoice, mountNativeChoiceLayer } from '../src/ui/native-choice.js';
import { buildNativeChoicePlan, paintNativeChoice, validateNativeChoiceAssets } from '../src/render/native-choice.js';
import {
  CHOICE_SOFTKEY_ZONE,
  SKIP_SOFTKEY_ZONE,
  choiceRequestFor,
  createChoicePaintTracker,
  isChoiceSoftkeyPoint,
  isSameChoiceReceipt,
  isSameOwnerSession,
  isSkipSoftkeyPoint,
  isUnconfirmedChoiceSnapshot,
  probeDrawableOnContext,
  shortMenuLeafFor,
} from '../src/game/native-choice-host.js';
import { choiceTabAvailable, createNativeMenu } from '../src/ui/native-menu.js';
import { Renderer } from '../src/render/renderer.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import fs from 'node:fs';

const root = new URL('..', import.meta.url);
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));
const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (profile) => getProfileName(catalogs, profile),
};

function synthMap({ id = 900, conds = ['01'], funcs = ['0e01'], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map, overrides = {}) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
  characterData,
  ...overrides,
});
const twoWay = () => synthMap({
  id: 105, conds: ['01'], funcs: ['', '330708090304'],
  strings: [[7, 'go?'], [8, 'yes'], [9, 'no']],
});
const threeWay = () => synthMap({
  id: 105, conds: ['01'], funcs: ['', '320708090a030405'],
  strings: [[7, 'go?'], [8, 'a'], [9, 'b'], [10, 'c']],
});

// ---- VM begin/finish seam (unchanged by the source correction) ----

test('begin commits quest immediately with queue/body frozen; finish pumps once', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const before = s.snapshot();
  assert.equal(before.wait, 'select');
  assert.equal(before.select.confirmed, false);
  const queueBefore = JSON.stringify(before.queue);
  const bodyBefore = before.dialogue?.textId;
  const id = before.select.id;
  s.beginSelectConfirm(1, id);
  const mid = s.snapshot();
  assert.equal(mid.wait, 'select');
  assert.equal(mid.select.confirmed, true);
  assert.equal(mid.select.confirmedIndex, 1);
  assert.equal(mid.select.questId, 4);
  assert.equal(mid.dialogue?.textId, bodyBefore);
  assert.equal(JSON.stringify(mid.queue), queueBefore);
  assert.equal((mid.switches.quest[1] >> 6) & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.throws(() => s.beginSelectConfirm(0, id), /already confirmed/);
  assert.throws(() => s.finishSelectResume('select:wrong'), /stale/);
  assert.throws(() => s.finishSelectResume(id.slice(0, 0) || 'x'), /stale/);
  s.finishSelectResume(id);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  const fx2 = s.drainEffects().map((e) => e.type);
  assert.equal(fx2.filter((t) => t === 'selectResult').length, 0);
  assert.equal(fx2.filter((t) => t === 'selectResume').length, 1);
  assert.throws(() => s.finishSelectResume(id), /not waiting/);
});

test('Approved ROP1-B153 (S10-02): a resolved choice drops the popup record instead of leaving it open', () => {
  // EventMgr_drawSelect 0x35b48 phase-0 tail: at 0x35b4c/0x35b50 a zero phase
  // branches to 0x35c18..0x35c20, the tail call to EventMgr_closeEvtPopup
  // 0x354dc. EventMgr_Render only calls drawSelect behind EventMgr_isSelectPopup
  // 0x35534 (type==3 && (int8)phase>0), and EventMgr_tickMovie arm 50/51
  // (0x37d44) only clears lastFuncIndex, so the APK never closes the record:
  // _evtNtPopup stays {type 3, phase 0} until the next event. That state is
  // neither isSelectPopup nor isNtPopup, so the port drops the record instead.
  const s = synthSession(twoWay());
  s.loadMap(105);
  const before = s.snapshot();
  const id = before.select.id;
  const questId = before.select.options[0].questId;
  s.beginSelectConfirm(0, id);
  s.finishSelectResume(id);
  const snap = s.snapshot();
  assert.equal(snap.select, null, 'the resolved choice leaves no popup record');
  assert.notEqual(snap.wait, 'select', 'the choice wait is retired with it');
  const resume = s.drainEffects().filter((e) => e.type === 'selectResume');
  assert.equal(resume.length, 1, 'the resolved identity moves to the resume effect');
  assert.deepEqual([resume[0].index, resume[0].questId, resume[0].selectId], [0, questId, id]);
});

test('respondSelect composes begin+finish without double quest effects', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const id = s.snapshot().select.id;
  s.respondSelect(0);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  assert.equal(end.switches.quest[0] & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.equal(fx.filter((t) => t === 'selectResume').length, 1);
});

test('confirmed legacy respondSelect rejects every index; only finish releases', () => {
  // Independent frozen-VM canary shape: begin, then respondSelect(-1/999/0).
  for (const index of [-1, 999, 0]) {
    const s = synthSession(twoWay());
    s.loadMap(105);
    const id = s.snapshot().select.id;
    s.beginSelectConfirm(0, id);
    const before = s.snapshot();
    s.drainEffects();
    assert.throws(() => s.respondSelect(index), /already confirmed/);
    // Wait/body/queue/chosen quest/effects preserved; nothing pumped.
    const after = s.snapshot();
    assert.equal(after.wait, 'select');
    assert.deepEqual(after.select, before.select);
    assert.deepEqual(after.queue, before.queue);
    assert.equal(after.dialogue?.textId, before.dialogue?.textId);
    assert.equal(after.switches.quest[0] & 3, 1);
    assert.deepEqual(s.drainEffects(), []);
  }
  // Fresh unconfirmed legacy path still composes begin+finish exactly once.
  const s = synthSession(twoWay());
  s.loadMap(105);
  s.respondSelect(1);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  assert.equal((end.switches.quest[1] >> 6) & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.equal(fx.filter((t) => t === 'selectResume').length, 1);
  // Fresh invalid indices still rejected before any write.
  const t = synthSession(twoWay());
  t.loadMap(105);
  assert.throws(() => t.respondSelect(-1), RangeError);
  assert.throws(() => t.respondSelect(999), RangeError);
  assert.equal(t.snapshot().wait, 'select');
  assert.equal(t.snapshot().select.confirmed, false);
});

test('identical-label replacement invalidates the stale id', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const first = s.snapshot().select.id;
  s.beginSelectConfirm(0, first);
  s.finishSelectResume(first);
  // A new request with identical labels gets a new id (monotonic gen).
  s.loadMap(105);
  const second = s.snapshot().select.id;
  assert.notEqual(first, second);
  assert.throws(() => s.finishSelectResume(first), /stale/);
  assert.throws(() => s.beginSelectConfirm(0, first), /stale/);
});

test('two-way and three-way paths carry opcode + quest/body metadata', () => {
  const s2 = synthSession(twoWay());
  s2.loadMap(105);
  const v2 = s2.snapshot();
  assert.equal(v2.select.options.length, 2);
  assert.equal(v2.select.opcode, 51);
  assert.deepEqual(v2.select.options.map((o) => o.labelText), ['yes', 'no']);
  const req2 = choiceRequestFor(v2);
  assert.deepEqual(req2.labels, ['yes', 'no']);
  assert.deepEqual(req2.quests, [3, 4]);
  assert.equal(req2.body, 'go?');
  const s3 = synthSession(threeWay());
  s3.loadMap(105);
  const v3 = s3.snapshot();
  assert.equal(v3.select.options.length, 3);
  assert.equal(v3.select.opcode, 50);
  assert.deepEqual(v3.select.options.map((o) => o.labelText), ['a', 'b', 'c']);
  const req3 = choiceRequestFor(v3);
  assert.equal(req3.opcode, 50);
});

// ---- corrected guards: NO facade is relaxed during a choice ----

test('restored player-actions keeps every facade room-idle-guarded during a choice', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const snap = s.snapshot();
  assert.equal(isRoomIdle(snap), false);
  assert.equal(isUnconfirmedChoiceSnapshot(snap), true);
  // World operations stay blocked.
  assert.throws(() => inspectAt(s, { x: 0, y: 0 }, snap, { sprites: [] }), /room busy/);
  assert.throws(() => useItemOn(s, 0, 1), /room busy/);
  assert.throws(() => useTransferredItemOn(s, 1), /room busy/);
  assert.throws(() => movePlayerCursor(s, snap, 1, 0), /room busy/);
  // Menu/item facades stay blocked too (source correction: bag ingress is
  // impossible through original navigation, so no guard is relaxed).
  assert.throws(() => armCombineSlot(s, 0), /room busy/);
  assert.throws(() => openTransferSlot(s, 0), /room busy/);
  assert.throws(() => combineItems(s, catalogs, 0, 1), /room busy/);
  assert.throws(() => disassembleItem(s, catalogs, 0), /room busy/);
  // Confirmed phases stay blocked as well.
  s.beginSelectConfirm(0, snap.select.id);
  const confirmed = s.snapshot();
  assert.equal(isUnconfirmedChoiceSnapshot(confirmed), false);
  assert.throws(() => armCombineSlot(s, 0), /room busy/);
  assert.throws(() => openTransferSlot(s, 0), /room busy/);
});

// ---- consumer phase1 -> 0 -> finish (defect 5 positive + negatives) ----

test('consumer countdown: begin, eight successful draws 8..1, phase-0 close, finish once', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const live = s.snapshot();
  const req = choiceRequestFor(live);
  const choice = createNativeChoice({ id: req.id, opcode: req.opcode, labels: req.labels, body: req.body, quests: req.quests, W: req.W, H: req.H });
  // Phase 9 paints without ticking and without VM writes.
  assert.equal(choice.onPaintSuccess().effect, 'painted');
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(s.snapshot().wait, 'select');
  // Real confirm: controller 9 -> 8, VM quest immediately, wait retained.
  const intent = choice.handleKey('Enter');
  assert.equal(intent.effect, 'confirm');
  s.beginSelectConfirm(intent.index, req.id);
  assert.equal(s.snapshot().wait, 'select');
  assert.equal(s.snapshot().select.confirmed, true);
  // Eight successful draws consume 8..1 (draw-then-decrement).
  const tracker = createChoicePaintTracker();
  tracker.reset(req.id);
  const drawn = [];
  for (let i = 0; i < 8; i++) {
    const cur = choice.snapshot();
    assert.ok(tracker.shouldAdvance({ id: req.id, drawn: cur.phase, selection: cur.selection }));
    // Duplicate receipt for the same phase/selection never ticks again.
    assert.equal(tracker.shouldAdvance({ id: req.id, drawn: cur.phase, selection: cur.selection }), false);
    const tick = choice.onPaintSuccess();
    assert.equal(tick.effect, 'painted');
    drawn.push(tick.drawn);
  }
  assert.deepEqual(drawn, [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(choice.snapshot().phase, 0);
  // VM still waits: no queue/body advance until the native countdown ends.
  assert.equal(s.snapshot().wait, 'select');
  // Phase-0 close plan paints no rows; one successful phase-0 frame closes.
  const closePlan = buildNativeChoicePlan(choice.snapshot());
  assert.equal(closePlan.close, true);
  assert.deepEqual(closePlan.rows, []);
  assert.equal(validateNativeChoiceAssets(closePlan, undefined), true);
  assert.ok(tracker.shouldAdvance({ id: req.id, drawn: 0, selection: choice.snapshot().selection }));
  const close = choice.onPaintSuccess();
  assert.equal(close.effect, 'close');
  assert.equal(close.id, req.id);
  // A second close call never re-emits.
  assert.equal(choice.onPaintSuccess().effect, 'none');
  // Finish resumes exactly once with the same identity.
  s.finishSelectResume(req.id);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  assert.equal(end.switches.quest[0] & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.equal(fx.filter((t) => t === 'selectResume').length, 1);
  assert.throws(() => s.finishSelectResume(req.id), /not waiting/);
});

test('consumer negatives: short countdown never closes; stale finish rejected', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const req = choiceRequestFor(s.snapshot());
  const choice = createNativeChoice({ id: req.id, opcode: req.opcode, labels: req.labels, body: req.body, quests: req.quests, W: req.W, H: req.H });
  choice.handleKey('Enter');
  s.beginSelectConfirm(0, req.id);
  for (let i = 0; i < 7; i++) choice.onPaintSuccess();
  assert.equal(choice.snapshot().phase, 1);
  // Seven draws are not eight: no close, VM still waiting.
  assert.equal(s.snapshot().wait, 'select');
  assert.throws(() => s.finishSelectResume('select:stale:9:9:9'), /stale/);
  assert.throws(() => s.beginSelectConfirm(5, req.id), /already confirmed|out of range/);
});

// ---- complete-frame canaries (defect 6): zero writes until valid commit ----

function spyCtx() {
  const calls = [];
  return {
    calls,
    ctx: {
      canvas: { width: 240, height: 400 },
      save() { calls.push(['save']); },
      restore() { calls.push(['restore']); },
      fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
      getImageData(x, y, width, height) {
        calls.push(['getImageData', x, y, width, height]);
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
      },
      putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
      drawImage() { calls.push(['drawImage']); },
      createPattern() { calls.push(['createPattern']); return {}; },
      set globalAlpha(v) { calls.push(['globalAlpha', v]); },
      get globalAlpha() { return 1; },
      set fillStyle(v) { calls.push(['fillStyle', v]); },
      get fillStyle() { return ''; },
    },
  };
}

function stubFont() {
  return { drawLine(ctx, text, x, y) { ctx.fillRect(x, y, String(text).length, 1); return { width: 0, drawn: 0 }; } };
}

test('failed drawable probe writes nothing: forged art fails before any bar pixel', () => {
  const choice = createNativeChoice({ id: 'forge', labels: ['a', 'b'], W: 240, H: 400 });
  const plan = buildNativeChoicePlan(choice.snapshot());
  // Forged property-only source passes the structural shape check...
  const forged = { width: 9, height: 9 };
  assert.doesNotThrow(() => validateNativeChoiceAssets(plan, { rmgm: [null, forged], font: stubFont() }));
  // ...but fails the target-context probe with zero context writes.
  const spy = spyCtx();
  spy.ctx.createPattern = () => { spy.calls.push(['createPattern']); throw { name: 'InvalidStateError' }; };
  assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, { rmgm: [null, forged], font: stubFont() }), /not drawable on target context/);
  assert.deepEqual(spy.calls.filter((c) => c[0] !== 'createPattern'), []);
  assert.equal(probeDrawableOnContext(spyCtx().ctx, forged), true);
  assert.throws(() => probeDrawableOnContext({ createPattern() { throw { name: 'TypeError' }; } }, forged), /not drawable on target context/);
  assert.throws(() => probeDrawableOnContext(null, forged), /no drawable probe/);
  // Phase never moved and no close was emitted.
  assert.equal(choice.snapshot().phase, 9);
});

test('private composition: choice paints offscreen, one present; fault leaves visible pixels', async () => {
  const makeCtx = () => {
    const calls = [];
    return {
      calls,
      ctx: {
        canvas: { width: 240, height: 400 },
        save() { calls.push(['save']); },
        restore() { calls.push(['restore']); },
        fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
        getImageData(x, y, width, height) {
          calls.push(['getImageData', x, y, width, height]);
          return { width, height, data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
        drawImage() { calls.push(['drawImage']); },
        createPattern() { calls.push(['createPattern']); return {}; },
        set globalAlpha(v) { calls.push(['globalAlpha', v]); },
        get globalAlpha() { return 1; },
        set fillStyle(v) { calls.push(['fillStyle', v]); },
        get fillStyle() { return ''; },
        set imageSmoothingEnabled(v) { calls.push(['smoothing', v]); },
        get imageSmoothingEnabled() { return false; },
      },
    };
  };
  const visible = makeCtx();
  const priv = makeCtx();
  const fakeCanvas = { width: 0, height: 0, getContext: () => priv.ctx };
  const hadDocument = typeof globalThis.document !== 'undefined';
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas };
  try {
    const renderer = new Renderer({ getContext: () => visible.ctx });
    renderer.loadImage = async () => ({ width: 8, height: 8 });
    renderer.loadCursor = async () => null;
    const font = stubFont();
    renderer.setFont(font);
    const sceneState = { screen: 'scene', map: null, skipMap: true, overlay: null, effectSprite: null, effectImage: null, closeup: null, face: null, frame: null, name: null, text: null, popup: null };
    const choice = createNativeChoice({ id: 'priv', labels: ['a', 'b'], W: 240, H: 400 });
    const plan = buildNativeChoicePlan(choice.snapshot());
    const assets = { font, rmgm: [null, { width: 9, height: 9 }] };
    // Success: room + choice compose on the private frame; the visible
    // context sees exactly one presentation and nothing else.
    visible.calls.length = 0;
    const prep = await renderer.prepareScene(sceneState);
    assert.equal(prep.status, 'ready');
    const out = renderer.commitPreparedScene(prep, {
      choice: (target) => paintNativeChoice(target, plan, assets),
    });
    assert.equal(out.status, 'painted');
    assert.deepEqual(visible.calls, [['save'], ['globalAlpha', 1], ['drawImage'], ['restore']]);
    assert.equal(priv.calls.filter((c) => c[0] === 'putImageData').length, 10, 'both choice rows paint their fill and inclusive lines on the private frame');
    // Fault: the genuine font draws line 1 then raises on required line 2.
    // The visible frame keeps its prior COMPLETE pixels; no receipt, phase kept.
    let draws = 0;
    const faultFont = {
      drawLine(ctx, text, x, y) {
        draws += 1;
        if (draws === 2) throw new Error('required-choice second-line paint failure');
        return font.drawLine(ctx, text, x, y);
      },
    };
    const before = [...visible.calls];
    const prep2 = await renderer.prepareScene(sceneState);
    assert.equal(prep2.status, 'ready');
    // The painter resolves the genuine renderer font first (as in
    // production), so the fault rides on setFont like the observer.
    renderer.setFont(faultFont);
    assert.throws(() => renderer.commitPreparedScene(prep2, {
      choice: (target) => paintNativeChoice(target, plan, { font, rmgm: [null, { width: 9, height: 9 }] }),
    }), /required-choice second-line paint failure/);
    assert.deepEqual(visible.calls, before);
    assert.equal(choice.snapshot().phase, 9);
  } finally {
    if (hadDocument) globalThis.document = savedDocument;
    else delete globalThis.document;
  }
});

test('renderer seam: prepare writes nothing; stale preparation never commits', async () => {
  const spy = spyCtx();
  const renderer = new Renderer({ getContext: () => spy.ctx });
  renderer.loadImage = async () => ({ width: 8, height: 8 });
  renderer.loadCursor = async () => null;
  const sceneState = { screen: 'scene', map: null, overlay: null, effectSprite: null, effectImage: null, closeup: null, face: null, frame: null, name: null, text: null, popup: null };
  const prep = await renderer.prepareScene(sceneState);
  assert.equal(prep.status, 'ready');
  assert.deepEqual(spy.calls, []);
  // A superseding generation invalidates the preparation: commit nothing.
  renderer.invalidate();
  assert.deepEqual(renderer.commitPreparedScene(prep), { status: 'stale', geometry: null });
  assert.deepEqual(spy.calls, []);
  // A fresh preparation commits exactly one complete frame.
  const prep2 = await renderer.prepareScene(sceneState);
  assert.equal(prep2.status, 'ready');
  const out = renderer.commitPreparedScene(prep2);
  assert.equal(out.status, 'painted');
  assert.ok(spy.calls.length > 0);
});

// ---- receipt + session identity (defect 7) ----

test('identical select ids across sessions cannot rescue stale work', () => {
  const map = twoWay();
  const a = synthSession(map);
  const b = synthSession(map);
  a.loadMap(105);
  b.loadMap(105);
  // Fresh sessions on the same map legitimately share the first id string
  // (generation restarts per session): the host must compare session objects.
  assert.equal(a.snapshot().select.id, b.snapshot().select.id);
  assert.equal(isSameOwnerSession(a, a), true);
  assert.equal(isSameOwnerSession(a, b), false);
  assert.equal(isSameOwnerSession(null, b), false);
  // Pure receipt agreement over live snapshots.
  const liveA = a.snapshot();
  const choice = createNativeChoice({ id: liveA.select.id, opcode: 51, labels: ['yes', 'no'], W: 240, H: 400 });
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), liveA.select.id, 9, 0), true);
  assert.equal(isSameChoiceReceipt(b.snapshot(), choice.snapshot(), liveA.select.id, 9, 0), true);
  // ...but the session half still rejects cross-session use.
  assert.equal(isSameOwnerSession(b, a), false);
  // Moved phase/selection or detached/closed owners never validate.
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), liveA.select.id, 8, 0), false);
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), 'select:other', 9, 0), false);
  choice.teardown();
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), liveA.select.id, 9, 0), false);
});

// ---- softkey zone (item 4) ----

test('Approved ROP1-B259 (S06-01): phase-9 choice MENU and SKIP zones cover the drawn 57x15 button, x183..239/y383..399', () => {
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.equal(isChoiceSoftkeyPoint(183, 383), true);
  assert.equal(isChoiceSoftkeyPoint(190, 383), true);
  assert.equal(isChoiceSoftkeyPoint(197, 390), true);
  assert.equal(isChoiceSoftkeyPoint(198, 383), true);
  assert.equal(isChoiceSoftkeyPoint(237, 397), true);
  assert.equal(isChoiceSoftkeyPoint(218, 390), true);
  // The drawn box's right column x239 and bottom row y399 are inside (B259).
  assert.equal(isChoiceSoftkeyPoint(238, 398), true);
  assert.equal(isChoiceSoftkeyPoint(238, 397), true);
  assert.equal(isChoiceSoftkeyPoint(237, 398), true);
  assert.equal(isChoiceSoftkeyPoint(239, 399), true);
  // Packs 2-6 keep the APK zone x198..238, y383..398.
  assert.equal(isChoiceSoftkeyPoint(238, 398, { packId: 2 }), true);
  assert.equal(isChoiceSoftkeyPoint(183, 390, { packId: 2 }), false);
  // Outside the drawn button: x182, y382, x240 and y400.
  assert.equal(isChoiceSoftkeyPoint(182, 390), false);
  assert.equal(isChoiceSoftkeyPoint(190, 382), false);
  assert.equal(isChoiceSoftkeyPoint(240, 390), false);
  assert.equal(isChoiceSoftkeyPoint(218, 400), false);
  assert.equal(isChoiceSoftkeyPoint(NaN, 390), false);
  // SKIP phases use the same grown drawn-button zone in Pack 1.
  assert.equal(isSkipSoftkeyPoint(183, 385), true);
  assert.equal(isSkipSoftkeyPoint(197, 390), true);
  assert.equal(isSkipSoftkeyPoint(198, 383), true);
  assert.equal(isSkipSoftkeyPoint(237, 397), true);
  assert.equal(isSkipSoftkeyPoint(238, 398), true);
  assert.equal(isSkipSoftkeyPoint(239, 399), true);
  assert.equal(isSkipSoftkeyPoint(182, 390), false);
  assert.equal(isSkipSoftkeyPoint(218, 382), false);
  assert.equal(isSkipSoftkeyPoint(238, 398, { packId: 2 }), true);
  assert.equal(isSkipSoftkeyPoint(183, 390, { packId: 2 }), false);
  assert.equal(isChoiceSoftkeyPoint(197, 390, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(198, 383, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(237, 397, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(238, 398, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(182, 390, { skip: true }), false);
});

// ---- choiceRef notebook mode (item 3): tabs 1/2 only ----

test('choice reference mode restricts overview to tabs 1/2; idle mode unchanged', () => {
  const menu = createNativeMenu({});
  menu.open(0, { choiceRef: true });
  let snap = menu.snapshot();
  assert.equal(snap.choiceRef, true);
  assert.equal(snap.tab, 1);
  // Bag/options/quit unreachable by touch, keyboard nav, and confirm.
  assert.equal(menu.touchTab(0).effect, 'none');
  assert.equal(menu.touchTab(3).effect, 'none');
  assert.equal(menu.touchTab(4).effect, 'none');
  assert.equal(menu.snapshot().tab, 1);
  menu.move('down');
  assert.equal(menu.snapshot().tab, 2);
  menu.move('down');
  assert.equal(menu.snapshot().tab, 1);
  menu.move('up');
  assert.equal(menu.snapshot().tab, 2);
  menu.touchTab(2);
  assert.equal(menu.snapshot().tab, 2);
  // Confirm on 1/2 keeps the existing reference fallbacks.
  assert.equal(menu.confirm().effect, 'open-keywords-fallback');
  menu.touchTab(1);
  assert.equal(menu.confirm().effect, 'open-chars-fallback');
  menu.close();
  assert.equal(menu.snapshot().choiceRef, false);
  // Ordinary idle mode keeps all five tabs.
  menu.open(0);
  assert.equal(menu.snapshot().choiceRef, false);
  menu.touchTab(0);
  assert.equal(menu.snapshot().tab, 0);
  menu.touchTab(4);
  assert.equal(menu.snapshot().tab, 4);
  menu.close();
});

// ---- shortcut entry + tab availability (defect 3) ----

test('shortMenuLeafFor maps pending-choice 7/9 shortcuts to EventMgr leaf kinds only', () => {
  assert.equal(shortMenuLeafFor('chars'), 'char');
  assert.equal(shortMenuLeafFor('keywords'), 'keyword');
  assert.equal(shortMenuLeafFor('inventory'), null);
  assert.equal(shortMenuLeafFor('confirm'), null);
  assert.equal(shortMenuLeafFor(null), null);
});

test('choiceTabAvailable rejects forbidden tabs before any teardown', () => {
  const menu = createNativeMenu({});
  // Closed or ordinary menus: everything available (no restriction).
  assert.equal(choiceTabAvailable(menu.snapshot(), 0), true);
  assert.equal(choiceTabAvailable(null, 0), true);
  menu.open(0, { choiceRef: true });
  const ref = menu.snapshot();
  assert.equal(ref.choiceRef, true);
  assert.equal(choiceTabAvailable(ref, 0), false);
  assert.equal(choiceTabAvailable(ref, 1), true);
  assert.equal(choiceTabAvailable(ref, 2), true);
  assert.equal(choiceTabAvailable(ref, 3), false);
  assert.equal(choiceTabAvailable(ref, 4), false);
  // Owner method agrees with the snapshot query.
  assert.equal(menu.snapshot().choiceRef, true);
  menu.close();
  assert.equal(choiceTabAvailable(menu.snapshot(), 0), true);
  menu.open(0);
  assert.equal(choiceTabAvailable(menu.snapshot(), 4), true);
  menu.close();
});

// ---- paint receipts + ownership (kept) ----

test('paint receipts advance once per phase/selection; mismatch never advances', () => {
  const tracker = createChoicePaintTracker();
  assert.equal(tracker.shouldAdvance({ id: 'A', drawn: 8, selection: 0 }), true);
  assert.equal(tracker.shouldAdvance({ id: 'A', drawn: 8, selection: 0 }), false);
  assert.equal(tracker.shouldAdvance({ id: 'A', drawn: 7, selection: 0 }), true);
  assert.equal(tracker.shouldAdvance({ id: 'B', drawn: 8, selection: 0 }), true);
  // Missing art fails before any context write; phase never moves.
  const choice = createNativeChoice({ id: 'art', labels: ['a', 'b'], W: 240, H: 400 });
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.throws(() => validateNativeChoiceAssets(plan, {}), /p\/RMGM/);
  assert.equal(choice.snapshot().phase, 9);
});

test('keyboard/pointer ownership: phase 9 selects, confirm carries id; 8..0 ignored', () => {
  const choice = createNativeChoice({ id: 'own', labels: ['a', 'b'], W: 240, H: 400 });
  assert.equal(choice.handleKey('ArrowDown').effect, 'select');
  assert.equal(choice.snapshot().selection, 1);
  const confirm = choice.handleKey('Enter');
  assert.equal(confirm.effect, 'confirm');
  assert.equal(confirm.id, 'own');
  assert.equal(choice.handleKey('ArrowDown').effect, 'ignored');
  // Pointer: different row selects, selected row confirms, gap inert.
  const touch = createNativeChoice({ id: 'tap', labels: ['a', 'b'], W: 240, H: 400 });
  assert.equal(touch.handleTap(100, 180).effect, 'select');
  assert.equal(touch.handleTap(100, 180).effect, 'confirm');
  const gap = createNativeChoice({ id: 'gap2', labels: ['a', 'b'], W: 240, H: 400 });
  assert.equal(gap.handleTap(100, 172).effect, 'none');
});

test('detached mount callbacks stay inert for identical-id replacements', () => {
  const makeEl = (tag) => {
    const el = {
      tag, children: [], attrs: {}, listeners: {}, style: {}, textContent: '', hidden: false, disabled: false,
      append(child) { this.children.push(child); return child; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-choice-action="([^"]+)"\]\[data-index="([^"]+)"\]$/.exec(sel);
        if (!m) return null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-choice-action'] === m[1] && c.attrs['data-index'] === m[2]) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-choice-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-choice-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
  };
  const layer = doc.createElement('div');
  const seen = [];
  const a = createNativeChoice({ id: 'same', labels: ['x', 'y'], W: 240, H: 400 });
  const mountA = mountNativeChoiceLayer(doc, layer, a.snapshot(), {
    onSelect: (id, i) => seen.push(['old-select', id, i]),
    onConfirm: (id, i) => seen.push(['old-confirm', id, i]),
  });
  // Save a detached old button, then retire the mount and replace it with
  // identical id/labels (the stale-generation hazard).
  const savedOld = layer.querySelector('button[data-choice-action="row"][data-index="1"]');
  assert.ok(savedOld, 'old row control exists before teardown');
  mountA.teardown();
  const b = createNativeChoice({ id: 'same', labels: ['x', 'y'], W: 240, H: 400 });
  mountNativeChoiceLayer(doc, layer, b.snapshot(), {
    onSelect: (id, i) => seen.push(['new-select', id, i]),
    onConfirm: (id, i) => seen.push(['new-confirm', id, i]),
  });
  // The saved detached button stays inert even with an identical id.
  savedOld.listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen, []);
  // The replacement mount is live: its own different-row control selects.
  const fresh = layer.querySelector('button[data-choice-action="row"][data-index="1"]');
  assert.ok(fresh && fresh !== savedOld, 'replacement row control mounted');
  fresh.listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen, [['new-select', 'same', 1]]);
  assert.equal(layer.hidden, false);
});

// ---- phase0 close regression (integration correction 1): the close frame
// takes the private whole-frame path through a no-op choice closure —
// never a direct-live paint — and only its successful present may advance
// the drawn-0 receipt and emit close. A late fault (second required fill
// throws after the first write) keeps the prior complete frame with no
// receipt and the controller still waiting at phase 0. Behavioral over
// the real composition seam; never a source-text assertion.

test('phase0 close commits privately with a no-op closure; late fault keeps the prior complete frame with no receipt', async () => {
  const { createHash } = await import('node:crypto');
  const makeCtx = () => {
    const calls = [];
    return {
      calls,
      ctx: {
        canvas: { width: 240, height: 400 },
        save() { calls.push(['save']); },
        restore() { calls.push(['restore']); },
        fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
        getImageData(x, y, width, height) {
          calls.push(['getImageData', x, y, width, height]);
          return { width, height, data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
        drawImage() { calls.push(['drawImage']); },
        createPattern() { calls.push(['createPattern']); return {}; },
        set globalAlpha(v) { calls.push(['globalAlpha', v]); },
        get globalAlpha() { return 1; },
        set fillStyle(v) { calls.push(['fillStyle', v]); },
        get fillStyle() { return ''; },
        set imageSmoothingEnabled(v) { calls.push(['smoothing', v]); },
        get imageSmoothingEnabled() { return false; },
      },
    };
  };
  const visible = makeCtx();
  const priv = makeCtx();
  const fakeCanvas = { width: 0, height: 0, getContext: () => priv.ctx };
  const hadDocument = typeof globalThis.document !== 'undefined';
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas };
  try {
    const renderer = new Renderer({ getContext: () => visible.ctx });
    renderer.loadImage = async () => ({ width: 8, height: 8 });
    renderer.loadCursor = async () => null;
    const font = stubFont();
    renderer.setFont(font);
    const sceneState = { screen: 'scene', map: null, skipMap: true, overlay: null, effectSprite: null, effectImage: null, closeup: null, face: null, frame: null, name: null, text: null, popup: null };
    const frameHash = () => createHash('sha256').update(JSON.stringify(visible.calls)).digest('hex');
    const assets = { font, rmgm: [null, { width: 9, height: 9 }] };
    // Clear construction writes (the constructor disables smoothing once);
    // every call below belongs to an explicit composition commit.
    visible.calls.length = 0;
    priv.calls.length = 0;

    // Drive a real controller: confirm at 9, then paint 8 with real rows.
    const choice = createNativeChoice({ id: 'phase0', labels: ['a', 'b'], W: 240, H: 400 });
    assert.equal(choice.handleKey('Enter').effect, 'confirm');
    assert.equal(choice.snapshot().phase, 8);
    const tracker = createChoicePaintTracker();
    tracker.reset('phase0');
    const plan8 = buildNativeChoicePlan(choice.snapshot());
    assert.equal(plan8.close, undefined);
    const prep8 = await renderer.prepareScene(sceneState);
    assert.equal(prep8.status, 'ready');
    const out8 = renderer.commitPreparedScene(prep8, {
      choice: (target) => paintNativeChoice(target, plan8, assets),
    });
    assert.equal(out8.status, 'painted');
    // Prior complete frame: exactly one present on the visible context.
    assert.deepEqual(visible.calls, [['save'], ['globalAlpha', 1], ['drawImage'], ['restore']]);
    assert.equal(priv.calls.filter((c) => c[0] === 'putImageData').length, 10, 'both choice rows paint their fill and inclusive lines on the private frame');
    const priorHash = frameHash();
    assert.ok(tracker.shouldAdvance({ id: 'phase0', drawn: 8, selection: 0 }), 'drawn-8 receipt advances once');

    // Ticks 8..1 land the controller at phase 0 without further commits.
    for (let i = 0; i < 8; i++) {
      const tick = choice.onPaintSuccess();
      assert.equal(tick.effect, 'painted');
    }
    assert.equal(choice.snapshot().phase, 0);
    const closePlan = buildNativeChoicePlan(choice.snapshot());
    assert.equal(closePlan.close, true);
    assert.deepEqual(closePlan.rows, []);
    assert.equal(validateNativeChoiceAssets(closePlan, undefined), true);

    // Late fault through the corrected no-op shape: the closure performs
    // its first required write on the handed private target, then the
    // second required fill throws. The commit propagates with the
    // presented frame untouched.
    const prepFault = await renderer.prepareScene(sceneState);
    assert.equal(prepFault.status, 'ready');
    const privWritesBefore = priv.calls.length;
    assert.throws(() => renderer.commitPreparedScene(prepFault, {
      choice: (target) => {
        target.ctx.fillRect(0, 0, 2, 2);
        throw new Error('required-choice second-fill paint failure');
      },
    }), /required-choice second-fill paint failure/);
    assert.ok(priv.calls.length > privWritesBefore, 'first write landed on the handed private target');
    assert.equal(frameHash(), priorHash, 'failed close keeps the prior complete visible frame');
    assert.equal(choice.snapshot().phase, 0, 'failed close keeps phase 0');
    assert.equal(choice.snapshot().closed, false, 'failed close emits nothing');

    // Successful phase-0 close through the no-op closure: the full room
    // stages with exactly one more present and no choice overlay rows.
    const prepClose = await renderer.prepareScene(sceneState);
    assert.equal(prepClose.status, 'ready');
    const outClose = renderer.commitPreparedScene(prepClose, {
      choice: (target) => {
        if (closePlan.close === true) return;
        paintNativeChoice(target, closePlan, assets);
      },
    });
    assert.equal(outClose.status, 'painted');
    assert.notEqual(frameHash(), priorHash, 'successful close presents a new complete frame');
    assert.deepEqual(
      visible.calls.slice(-4),
      [['save'], ['globalAlpha', 1], ['drawImage'], ['restore']],
      'close presents exactly once with no other visible writes',
    );
    // The failed frame above consumed no receipt: drawn 0 advances here
    // exactly once, then close emits once with the same identity.
    assert.equal(tracker.shouldAdvance({ id: 'phase0', drawn: 0, selection: choice.snapshot().selection }), true);
    assert.equal(tracker.shouldAdvance({ id: 'phase0', drawn: 0, selection: choice.snapshot().selection }), false);
    const close = choice.onPaintSuccess();
    assert.equal(close.effect, 'close');
    assert.equal(close.id, 'phase0');
    assert.equal(choice.onPaintSuccess().effect, 'none', 'close never re-emits');
  } finally {
    if (hadDocument) globalThis.document = savedDocument;
    else delete globalThis.document;
  }
});

// Native rule (S22-01):
// - MainActivity$GameSurface.onTouchEvent (DEX code_item 0x3c878) pc 0x4c emits action 19 (DOWN)
//   and pc 0x85/0x91 calls touchX/touchY (0x3c4f8 / 0x3c548) before queueTouch at pc 0xa4.
// - onHandleEvent (0x56964) -> MainFrame_PointPress (0x4d980) -> MainFrame_setTouchPoint (0x4df0c)
//   latches the actual projected point immediately without substituting row centers.
// - EventMgr_checkTouchSelect (0x35670) evaluates the stored point at EventMgr_Render (0x39744)
//   using MainFrame_isPointInZone (0x4db3c).
// - Port mountNativeChoiceLayer must deliver pointerdown coordinates via pointForEvent/onPoint,
//   swallow the subsequent physical click, and preserve detail-0 keyboard/accessibility clicks.
test('S22-01: choice mount delivers projected pointerdown coordinates, swallows click, keeps detail-0 row activation', () => {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-choice-action="([^"]+)"\]\[data-index="([^"]+)"\]$/.exec(sel);
        if (!m) return null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-choice-action'] === m[1] && c.attrs['data-index'] === m[2]) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-choice-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-choice-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
  };
  const layer = doc.createElement('div');
  const deliveredPoints = [];
  const queuedRows = [];
  const choice = createNativeChoice({ id: 's22-host', labels: ['Alpha', 'Beta'], W: 240, H: 400 });
  const snap = choice.snapshot();

  mountNativeChoiceLayer(doc, layer, snap, {
    nativePointerPress: true,
    pointForEvent: (event) => ({ x: event.clientX, y: event.clientY }),
    onPoint: (id, x, y) => deliveredPoints.push([id, x, y]),
    onSelect: (id, index) => queuedRows.push(['select', id, index]),
    onConfirm: (id, index) => queuedRows.push(['confirm', id, index]),
  });

  const buttons = layer.querySelectorAll('button[data-choice-action="row"]');
  assert.equal(buttons.length, 2);

  // Physical pointerdown delivers projected point (120, 175) immediately
  buttons[1].listeners.pointerdown({ pointerId: 1, button: 0, clientX: 120, clientY: 175, stopPropagation() {} });
  assert.deepEqual(deliveredPoints, [['s22-host', 120, 175]]);
  assert.equal(queuedRows.length, 0);

  // Subsequent physical click (detail: 1) is swallowed and never invokes onSelect/onConfirm
  let clickPrevented = false;
  buttons[1].listeners.click({ detail: 1, pointerId: 1, preventDefault() { clickPrevented = true; }, stopPropagation() {} });
  assert.equal(clickPrevented, true);
  assert.equal(queuedRows.length, 0);

  // Keyboard / screen reader click (detail: 0) activates row selection
  buttons[1].listeners.click({ detail: 0, stopPropagation() {} });
  assert.deepEqual(queuedRows, [['select', 's22-host', 1]]);
});
