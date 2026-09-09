// Actual app/VM/font functions in the existing bounded CPU host. Countdown
// acknowledgements below are explicit successful-component receipts, not a
// production asynchronous Renderer transaction or a fresh native route.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { describeCursor } from '../src/render/native-cursor.js';
import { planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { Renderer } from '../src/render/renderer.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const extras = extractHostFunctions(source, ['advanceInput', 'afterResume', 'frameLoop', 'nextTickAnchor',
  'choiceConfirmRow', 'choiceSelectRow', 'handleChoiceKey', 'cursorForSnapshot']);
const plain = value => JSON.parse(JSON.stringify(value));
const empty = () => {};
const choice = opcode => opcode === 50 ? [50, 7, 8, 9, 10, 3, 4, 5] : [51, 7, 8, 9, 3, 4];

function make({ opcode = 51, text = 'ABCD', command = choice(opcode), textMode = 'basic', candidate = host, candidateExtras = extras } = {}) {
  const h = makeDialogueChoiceHost(candidate, modules, { opcode, text, command, textMode });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, requestAnimationFrame: empty,
    gameTickMs: 50, lastTick: 100, lastPlaytimeTick: 100, playtimeMs: 0,
    lastMenuTick: 0, lastQuickRetry: 0, MENU_CADENCE_MS: 50, menuTickCount: 0,
    tickTimer: empty, resumeTimer: empty, revalidateMenuOwnership: empty,
    runAction: (_label, action) => action(1), consumeEntryEffects: empty,
    reportError: error => { throw error; }, appHidden: false, describeCursor,
    timerStatusText: () => 'off' });
  vm.runInContext(candidateExtras.source, c);
  const render = c.renderGame;
  c.renderGame = token => { const row = render(token); return row === undefined ? undefined : Promise.resolve(row); };
  let ticks = 0;
  const tick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => { ticks++; return tick(...args); };
  h.tickCount = () => ticks;
  h.paint();
  return h;
}

function replacement(h, instructions = [37, 255, 7]) {
  // A controlled map with the ORIGINAL corpus continuation shape. The
  // real VM executes opcode20/evaluateAndQueue, not a mocked reset method.
  for (const map of new Set([h.session.mapsById.get(900), h.ctx.maps.get(900)])) {
    map.conditions.chunks.push({ id: 2, hex: '02' });
    map.functions.chunks.push({ id: 2, hex: Buffer.from(instructions).toString('hex') });
  }
}

test('all 71 maps / 1017 original functions contain exactly 31 choice -> opcode20 suffixes', () => {
  let chunks = 0, instructions = 0;
  const sites = [];
  for (const map of modules.mapsJson.maps) for (const chunk of map.functions.chunks) {
    chunks++;
    const decoded = modules.script.decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: map.id, chunkId: chunk.id });
    instructions += decoded.length;
    decoded.forEach((ins, index) => {
      if (![50, 51].includes(ins.opcode)) return;
      const suffix = decoded.slice(index + 1);
      assert.equal(suffix.length, 1, `complete suffix ${map.id}:${chunk.id}:${ins.offset}`);
      assert.equal(suffix[0].opcode, 20, `actual event boundary ${map.id}:${chunk.id}:${ins.offset}`);
      sites.push({ map: map.id, chunk: chunk.id, opcode: ins.opcode });
    });
  }
  assert.equal(modules.mapsJson.maps.length, 71); assert.equal(chunks, 1017);
  assert.equal(instructions, 9540); assert.equal(sites.length, 31);
  assert.equal(sites.filter(site => site.opcode === 50).length, 12);
  assert.equal(sites.filter(site => site.opcode === 51).length, 19);
  // This enumerates authored continuations, not all normal-play state paths.
});

test('pinned ELF distinguishes select phase service, popup close and opcode20 initTextBox', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const word = address => n.read(address, 4).readUInt32LE();
  const call = address => {
    const w = word(address); assert.equal(w >>> 24, 0xeb);
    return address + 8 + ((w << 8) >> 8) * 4;
  };
  assert.equal(word(0x35544), 0xe1d231dc, 'signed popup type+0x1c');
  assert.equal(word(0x35548), 0xe3530003, 'type must be 3');
  assert.equal(word(0x35554), 0xe1d201de, 'signed phase+0x1e');
  assert.equal(word(0x35558), 0xe3500000, 'phase compared with zero');
  assert.equal(word(0x3555c), 0xd3a00000, '<=0 false');
  assert.equal(word(0x35560), 0xc3a00001, '>0 true');
  assert.equal(call(0x37d44), 0x35534, 'tickMovie 50/51 asks isSelectPopup');
  assert.equal(call(0x37ed4), 0x373a0, 'active choice body tickTextBox');
  assert.equal(word(0x37ed8), 0xe3a00001, 'select arm ignores text retirement false and keeps waiting');
  assert.equal(word(0x35464), 0xe5c23000, 'OK input arms _proceedTalk=1');
  assert.equal(call(0x36cbc), 0x36b9c, 'setSelect calls setTextBox, not initTextBox');
  assert.equal(word(0x35c20), 0xeafffe2d, 'phase0 drawSelect tail -> closeEvtPopup');
  for (const [address, expected] of [[0x354f0, 0xe5c2101e], [0x354f4, 0xe5c2101c], [0x354f8, 0xe5c2101d]]) {
    assert.equal(word(address), expected, 'close only retires the popup bytes');
  }
  assert.equal(call(0x395b8), 0x3800c, 'opcode20 tick -> endEvent');
  assert.equal(call(0x38014), 0x37f64, 'endEvent -> initTemp');
  assert.equal(call(0x37f70), 0x36000, 'initTemp -> initTextBox');
});

test('new choices hold the birth glyph and preserve the actual running arrow phase', () => {
  for (const opcode of [50, 51]) for (const textMode of ['basic', 'word']) {
    const h = make({ opcode, textMode, command: [14, 5, ...choice(opcode)] }), c = h.ctx;
    for (let i = 0; i < 5; i++) h.step();
    const scene = c.buildSceneState(h.session.snapshot());
    assert.equal(h.session.wait, 'select'); assert.equal(c.revealShown, 0);
    assert.equal(c.pagesCache.nativePagePending, true);
    // Approved ROP1-B140 (S09-01): blank choice-body birth frame suppresses continue arrow; completed page shows it with preserved MainFrame phase.
    assert.equal(scene.arrow, null);
    assert.equal(c.gameFrame, 5, 'not fixed to native sample frame0');
    h.paint(); h.paint(); assert.equal(c.revealShown, 0);
    h.step(); assert.equal(c.revealShown, textMode === 'basic' ? 1 : 4);
    assert.equal(c.gameFrame, 6); assert.equal(c.pagesCache.nativePagePending, false);
    assert.equal(h.paints.at(-1).arrow, textMode === 'word');
    if (textMode === 'basic') for (let i = 0; i < 3; i++) h.step();
    assert.equal(c.gameFrame, textMode === 'basic' ? 9 : 6);
    assert.deepEqual(plain(c.buildSceneState(h.session.snapshot()).arrow), { image: { url: '/assets/images/ea4564a78cbfa4da19b722d769b5008c1e8f3022dd97949fbbe40212aaf2781e.png', format: 'rgb565-indexed' }, x: 219, y: 377, up: false });
  }
});

test('actual app birth descriptor restores exactly the original 23 arrow pixels', async () => {
  const h = make(), c = h.ctx;
  // Approved ROP1-B140 (S09-01): birth frame and partial typing keep arrow === null; completed 4-char page restores the 23-pixel descriptor.
  assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
  for (let i = 0; i < 3; i++) {
    h.step(); assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null, 'not an always-arrow patch');
  }
  h.step();
  const descriptor = plain(c.buildSceneState(h.session.snapshot()).arrow);
  assert.ok(descriptor); assert.equal(descriptor.up, false);
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const image = await renderer.loadImage(descriptor.image.url, descriptor.image.format); await env.settle();
    renderer.paintComposedScene({ state: { arrow: descriptor }, showMap: null, geometry: null, arrowImage: image });
    const bytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
    const ink = [[1,1],[2,1],[3,1],[4,1],[5,1],[6,1],[7,1], [1,2],[2,2],[3,2],[4,2],[5,2],[6,2],[7,2],
      [2,3],[3,3],[4,3],[5,3],[6,3], [3,4],[4,4],[5,4], [4,5]];
    const expected = new Set(ink.map(([x,y]) => (377 + y) * 240 + 219 + x));
    let count = 0;
    for (let p = 0; p < 96000; p++) {
      const rgba = [...bytes.slice(p * 4, p * 4 + 4)];
      assert.deepEqual(rgba, expected.has(p) ? [231,48,24,255] : [0,0,0,255], `pixel ${p}`);
      if (expected.has(p)) count++;
    }
    assert.equal(count, 23);
  } finally { env.restore(); }
});

test('confirmed phase8 consumes pending OK once; the next phase0 event tick resumes without text service', () => {
  for (const opcode of [50, 51]) {
    const h = make({ opcode, text: 'A'.repeat(30), command: [...choice(opcode), 20, 2] }), c = h.ctx;
    replacement(h);
    h.step(); c.handleChoiceKey('confirm');
    const owner = c.choiceOwner, id = owner.id, body = h.session.dialogue;
    assert.equal(h.session.select.confirmed, true); assert.equal(owner.controller.snapshot().phase, 8);
    assert.equal(c.revealShown, 1, 'confirm repaint is not a Process tick');
    assert.equal(owner.textboxProceed.textbox, body);
    let services = 0;
    const reveal = c.tickDialogueReveal;
    c.tickDialogueReveal = (...args) => { services++; return reveal(...args); };
    const receipts = [];
    for (let phase = 8; phase >= 1; phase--) {
      const ticks = h.tickCount(), beforeServices = services;
      h.step(); assert.equal(h.tickCount(), ticks + 1);
      assert.equal(h.session.dialogue, body); assert.equal(h.session.wait, 'select');
      assert.equal(services - beforeServices, 1);
      // Approved ROP1-B235 (S10-02): a confirm while the page is still typing
      // retires the prompt box on its first service tick, exactly like a late
      // confirm, instead of completing the page and keeping the box.
      assert.equal(c.pagesCache.nativeTextboxRetired, true,
        'the confirmed choice retires the partial prompt in one step');
      assert.equal(c.revealShown, 0, 'no completed prefix survives the retirement');
      assert.equal(owner.textboxProceed, null);
      assert.equal(h.paints.at(-1).drawn, c.revealShown);
      const ctrl = owner.controller.snapshot(); assert.equal(ctrl.phase, phase);
      const receipt = { id, drawn: phase, selection: ctrl.selection };
      assert.equal(c.choicePaintTracker.shouldAdvance(receipt), true);
      const ack = owner.controller.onPaintSuccess();
      assert.equal(c.choicePaintTracker.shouldAdvance(receipt), false, 'duplicate receipt cannot decrement phase');
      receipts.push(ack.effect);
      assert.equal(h.session.dialogue, body, 'even close receipt is separate from VM finish');
    }
    assert.deepEqual(receipts, Array(8).fill('painted'));
    assert.equal(c.revealShown, 0); assert.equal(owner.controller.snapshot().closed, false);
    assert.equal(h.session.select.id, id);
    const ticks = h.tickCount(), beforeServices = services;
    h.step();
    assert.equal(h.tickCount(), ticks, 'phase0 resume must not also tick the yielded opcode20');
    assert.equal(services, beforeServices, 'tickMovie 0x37d50 skips tickTextBox');
    assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.session.select, null);
    assert.equal(h.session.dialogue, body); assert.equal(c.revealShown, 0);
  }
});

test('actual opcode20 boundary resets the next same-key body, not popup close', () => {
  // S06-sweep: EventMgr select confirm shows no post-answer text; pack 1 passes null, packs 2-6 keep the sentence.
  assert.match(source, /afterResume\(token, session\?\.\gamePack\?\.id === 1 \? null : '선택이 반영되었습니다\.', \{ choiceClosed: true \}\)/);
  for (const opcode of [50, 51]) {
    const h = make({ opcode, text: 'A'.repeat(30), command: [...choice(opcode), 20, 2] }), c = h.ctx;
    replacement(h); h.step(); c.handleChoiceKey('confirm');
    const body = h.session.dialogue, id = h.session.select.id;
    for (let phase = 8; phase >= 1; phase--) { h.step(); c.choiceOwner.controller.onPaintSuccess(); }
    const previousPhase = c.gameFrame, countBeforeResume = h.paints.length;
    assert.equal(h.session.select.id, id, 'eighth paint does not resume');
    h.step(); // EventMgr_Render 0x396a8 releases phase0 before its paint.
    assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.session.yieldTo.op, 20);
    assert.equal(c.gameFrame, previousPhase + 1, 'choice retirement preserves this Process increment');
    assert.equal(h.paints.length, countBeforeResume + 1, 'phase0 event tick paints the event frame without bars');
    Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
    const closingScene = c.buildSceneState(h.session.snapshot());
    // Approved ROP1-B235 (S10-02): the confirmed partial prompt was retired on
    // the first confirm service, so the phase0 close paint has neither the
    // retained body nor the phase-0 SKIP label before the follow-up event.
    assert.equal(closingScene.text, null);
    assert.equal(closingScene.hud?.textRight ?? null, null, 'no SKIP label at phase0');
    const paintCount = h.paints.length, previousPaint = h.paints.at(-1);
    h.step();
    assert.equal(h.session.wait, 'dialogue'); assert.notEqual(h.session.dialogue, body);
    assert.equal(h.session.dialogue.textId, 7); assert.equal(c.gameFrame, 0);
    assert.equal(h.paints.length, paintCount, 'opcode20 replaces the event without painting its new textbox');
    assert.equal(h.paints.at(-1), previousPaint, 'the whole previous framebuffer remains owned through replacement');
    assert.equal(c.revealShown, 0); assert.equal(c.pagesCache.textbox, h.session.dialogue);
    assert.equal(c.pagesCache.nativePagePending, true);
    h.step(); assert.equal(c.gameFrame, 1); assert.equal(c.revealShown, 1);
    assert.equal(h.paints.length, paintCount + 1, 'the next real tick paints the new textbox once');
    assert.notEqual(h.paints.at(-1), previousPaint);
    assert.equal(h.paints.at(-1).revealed, 1);
  }
});

test('negative control allowing phase0 still reaches the forbidden textbox service seam', () => {
  const needle = '&& revealChoicePhase.phase > 0 && revealChoicePhase.phase <= 9;';
  assert.equal(host.source.split(needle).length, 2, 'one reviewed production phase guard');
  const bad = { ...host, source: host.source.replace(needle,
    '&& revealChoicePhase.phase >= 0 && revealChoicePhase.phase <= 9;') };
  const h = make({ text: 'A'.repeat(30), candidate: bad }), c = h.ctx;
  h.step(); c.handleChoiceKey('confirm');
  for (let phase = 8; phase >= 1; phase--) { h.step(); c.choiceOwner.controller.onPaintSuccess(); }
  assert.equal(c.choiceOwner.controller.snapshot().phase, 0);
  // Approved ROP1-B235 (S10-02): the early confirm retired the body, so the
  // retirement latch and the phase guard are independent protections.
  assert.equal(c.pagesCache.nativeTextboxRetired, true); assert.equal(c.revealShown, 0);
  let calls = 0;
  const reveal = c.tickDialogueReveal;
  c.tickDialogueReveal = (...args) => { calls++; return reveal(...args); };
  // Isolate the reveal guard from the scheduled retirement owner.
  // This deliberately inconsistent VM/controller pair prevents resume;
  // normal confirmed phase0 is covered by the full lifecycle test above.
  h.session.select.confirmed = false;
  h.step(); assert.equal(calls, 1, 'the removed phase0 guard must be observable, not hidden by the retirement latch');
  assert.equal(c.revealShown, 0, 'the retirement latch keeps the retired body absent');
});

test('confirm on a blank initialized page consumes pending OK on its first prefix tick', () => {
  const h = make(), c = h.ctx, body = h.session.dialogue;
  c.handleChoiceKey('confirm');
  assert.equal(c.revealShown, 0); assert.equal(c.pagesCache.nativePagePending, true);
  h.step(); assert.equal(c.revealShown, 1); assert.equal(c.choiceOwner.textboxProceed.textbox, body);
  c.choiceOwner.controller.onPaintSuccess();
  // Approved ROP1-B235 (S10-02): that prefix tick is the first service with a
  // printable page, so the confirmed prompt retires there; the APK would
  // complete and keep the box through the confirm animation.
  h.step(); assert.equal(c.pagesCache.nativeTextboxRetired, true);
  assert.equal(c.revealShown, 0); assert.equal(c.choiceOwner.textboxProceed, null);
  Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
  const scene = c.buildSceneState(h.session.snapshot());
  assert.equal(scene.text, null); assert.equal(scene.arrow, null);
});

test('confirm on the last completed page retires text but preserves the popup countdown and quest', () => {
  for (const opcode of [50, 51]) {
    const h = make({ opcode, command: [...choice(opcode), 20, 2] }), c = h.ctx, body = h.session.dialogue, id = h.session.select.id;
    replacement(h);
    Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
    for (let tick = 0; tick < 4; tick++) h.step();
    assert.equal(c.gameFrame, 4); assert.equal(c.revealShown, 4);
    assert.equal(c.buildSceneState(h.session.snapshot()).hud.textRight, 'menu');
    c.handleChoiceKey('confirm'); assert.equal(c.revealShown, 4); assert.equal(c.gameFrame, 4);
    const confirmEffects = h.session.drainEffects();
    h.step();
    assert.equal(c.pagesCache.nativeTextboxRetired, true); assert.equal(c.gameFrame, 0);
    assert.equal(c.choiceOwner.textboxProceed, null); assert.equal(h.session.dialogue, body);
    assert.equal(h.session.wait, 'select'); assert.equal(h.session.select.id, id);
    assert.equal(h.session.select.confirmed, true); assert.equal(c.choiceOwner.controller.snapshot().phase, 8);
    const scene = c.buildSceneState(h.session.snapshot());
    assert.equal(scene.text, null); assert.equal(scene.frame, null); assert.equal(scene.arrow, null);
    assert.equal(scene.hud.textRight, null, 'actual HUD planner sees no retired framed-text owner');
    assert.equal(scene.hud.outer, true, 'event/map HUD remains owned; no full bottom is invented');
    assert.equal(scene.hud.bottom, null);
    assert.equal(confirmEffects.filter(e => e.type === 'selectResult').length, 1);
    for (let phase = 8; phase >= 1; phase--) {
      assert.equal(c.choiceOwner.controller.snapshot().phase, phase);
      c.choiceOwner.controller.onPaintSuccess();
      if (phase > 1) h.step();
      assert.equal(c.buildSceneState(h.session.snapshot()).text, null);
      assert.equal(h.session.select.id, id);
    }
    assert.equal(c.choiceOwner.controller.snapshot().phase, 0);
    h.step();
    assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.session.select, null);
    assert.equal(c.buildSceneState(h.session.snapshot()).text, null, 'phase0 never revives a retired choice textbox');
  }
});

test('confirm on a completed nonfinal page turns once without a birth arrow or immediate glyph', () => {
  const h = make({ text: 'A'.repeat(150) }), c = h.ctx;
  assert.equal(c.pagesCache.pages.length, 2);
  for (let tick = 0; tick < 93; tick++) h.step();
  assert.equal(c.revealShown, 93); assert.equal(c.pagesCache.nativeRawOffset, 93);
  c.handleChoiceKey('confirm'); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 93);
  h.step(); assert.equal(c.pageIndex, 1); assert.equal(c.revealShown, 0);
  assert.equal(c.pagesCache.nativeRawOffset, 93); assert.equal(c.pagesCache.nativePagePending, false);
  assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
  assert.equal(c.choiceOwner.textboxProceed, null); assert.notEqual(c.pagesCache.nativeTextboxRetired, true);
  c.choiceOwner.controller.onPaintSuccess(); h.step(); assert.equal(c.revealShown, 1);
});

test('choice up/down and first selection tap do not arm the textbox OK latch', () => {
  const h = make(), c = h.ctx;
  c.handleChoiceKey('down'); c.handleChoiceKey('up');
  assert.equal(c.choiceOwner.textboxProceed, undefined); assert.equal(h.session.select.confirmed, false);
  c.choiceSelectRow(1, c.choiceOwner.id);
  assert.equal(c.choiceOwner.controller.snapshot().selection, 1);
  assert.equal(c.choiceOwner.textboxProceed, undefined); assert.equal(h.session.select.confirmed, false);
  h.step(); assert.equal(c.revealShown, 1);
  c.choiceSelectRow(1, c.choiceOwner.id);
  assert.equal(h.session.select.confirmed, true); assert.equal(c.choiceOwner.textboxProceed.textbox, h.session.dialogue);
  h.step();
  // Approved ROP1-B235 (S10-02): the selected-row tap follows the same native
  // OK callback and retires the partially typed prompt in one step.
  assert.equal(c.pagesCache.nativeTextboxRetired, true);
  assert.equal(c.revealShown, 0);
  Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
  assert.equal(c.buildSceneState(h.session.snapshot()).text, null);
});

test('negative control dropping the actual confirm latch reproduces partial-body countdown', () => {
  const needle = 'owner.textboxProceed = { textbox: session.dialogue };';
  assert.equal(extras.source.split(needle).length, 2);
  const bad = { ...extras, source: extras.source.replace(needle, '/* negative control: omit native proceed input */') };
  const h = make({ text: 'A'.repeat(30), candidateExtras: bad }), c = h.ctx;
  h.step(); c.handleChoiceKey('confirm'); assert.equal(c.revealShown, 1);
  h.step(); assert.equal(c.revealShown, 2, 'the previous incomplete fix stays distinguishable from the actual input contract');
});

test('missing phase, detached controller and stale controller id cannot reveal', () => {
  for (const kind of ['missing-phase', 'detached', 'stale-controller-id']) {
    const h = make({ text: 'A'.repeat(30) }), c = h.ctx;
    if (kind === 'missing-phase') {
      const snapshot = c.choiceOwner.controller.snapshot;
      c.choiceOwner.controller.snapshot = () => { const { phase, ...rest } = snapshot(); return rest; };
    } else if (kind === 'detached') c.choiceOwner.controller.teardown();
    else {
      const snapshot = c.choiceOwner.controller.snapshot;
      c.choiceOwner.controller.snapshot = () => ({ ...snapshot(), id: 'stale-controller-id' });
    }
    h.step(); assert.equal(c.revealShown, 0, kind);
  }
});

test('identical choice ids in a replacement session do not reuse old body progress or queued input', () => {
  const h = make({ text: 'A'.repeat(30) }), c = h.ctx;
  h.step(); h.step(); const oldBody = h.session.dialogue, old = c.choiceOwner;
  c.paintBusy = true; c.choiceConfirmRow(0, old.id); assert.equal(c.pendingActions.length, 1);
  const next = make({ text: 'A'.repeat(30) }); assert.equal(next.session.select.id, old.id);
  c.session = next.session; c.lastSnap = next.session.snapshot(); c.paintBusy = false;
  c.pendingActions.shift().thunk(); assert.equal(next.session.select.confirmed, false);
  c.syncChrome(); h.paint();
  assert.notEqual(c.choiceOwner.session, old.session); assert.notEqual(c.pagesCache.textbox, oldBody);
  assert.equal(c.revealShown, 0); assert.equal(c.pagesCache.nativePagePending, true);
  assert.equal(old.controller.snapshot().detached, true);
});

test('pause/menu/hidden/pending paint and generic OK cannot consume choice reveal', () => {
  for (const owner of ['paused', 'menu', 'hidden', 'paint']) {
    const h = make(), c = h.ctx;
    const ticks = h.tickCount();
    if (owner === 'paused') c.paused = true;
    if (owner === 'menu') c.nativeMenu.isOpen = () => true;
    if (owner === 'hidden') c.appHidden = true;
    if (owner === 'paint') c.paintBusy = true;
    c.frameLoop(150); c.frameLoop(200);
    assert.equal(h.tickCount(), ticks); assert.equal(c.revealShown, 0);
    c.paused = false; c.nativeMenu.isOpen = () => false; c.appHidden = false; c.paintBusy = false;
    c.advanceInput(); assert.equal(c.revealShown, 0); assert.equal(h.session.select.confirmed, false);
    c.frameLoop(250); assert.equal(h.tickCount(), ticks + 1); assert.equal(c.revealShown, 1);
  }
});

test('ordinary dialogue and actual cursor planner keep their existing retirement contracts', () => {
  const h = make({ opcode: 37, command: [37, 255, 7] }), c = h.ctx;
  assert.equal(c.cursorForSnapshot(h.session.snapshot(), { doors: [], sprites: [], zones: [] }), null, 'event hides cursor');
  h.step(); assert.equal(c.revealShown, 1); assert.equal(h.paints.at(-1).arrow, false);
  c.advanceInput(); c.advanceInput(); assert.equal(c.revealShown, 1, 'duplicate keys only latch proceed');
  h.step(); assert.equal(c.revealShown, 4); assert.equal(c.gameFrame, 2);
  c.advanceInput(); assert.notEqual(h.session.dialogue, null);
  h.step(); assert.equal(h.session.dialogue, null); assert.equal(c.gameFrame, 0);
  const cursor = plain(c.cursorForSnapshot(h.session.snapshot(), { doors: [], sprites: [], zones: [] }));
  assert.equal(cursor.kind, 'sprite');
  assert.deepEqual(cursor.parts, [{ index: 0, flags: 0, image: 0, x: -4, y: -4, hex: '0000fcfc' }]);
  assert.equal(cursor.images[0].url.includes('57eb6a'), true, 'real original examine-cursor group');
});

test('Pack2/3 shared-host canaries retain glyph-only ordinary reveal and no new choice service', () => {
  for (const id of [2, 3]) {
    const ordinary = make({ opcode: 37, command: [37, 255, 7], text: 'A&' });
    ordinary.session.gamePack = { ...ordinary.session.gamePack, id };
    ordinary.step(); assert.equal(ordinary.ctx.revealShown, 1); assert.equal(ordinary.paints.at(-1).arrow, true);
    const other = make(); other.session.gamePack = { ...other.session.gamePack, id };
    other.step(); assert.equal(other.ctx.revealShown, 0); assert.equal(other.paints.at(-1).arrow, false);
    assert.equal(other.session.wait, 'select');
  }
});
