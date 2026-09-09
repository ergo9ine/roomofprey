/** Event skip mode (R06, native _bSkipEvent) and delay cutting (R31). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});

test('skip runs 5 textboxes + delay + fade to the acquisition popup', () => {
  const strings = [[1, 'a'], [2, 'b'], [3, 'c'], [4, 'd'], [5, 'e']];
  const func = '22012202220322042205' + '0e14' + '2f0005' + '350001';
  const s = synthSession(synthMap({ funcs: ['', func], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.isSkipping(), false);
  s.setSkipEvent(true);
  assert.equal(s.snapshot().skipping, true);
  // Input is dead while skipping (EventMgr_KeyPressed 0x37914..0x37920).
  s.advanceDialogue();
  assert.equal(s.snapshot().wait, 'dialogue');
  // One skip tick discards all boxes, zeroes the delay, and starts the
  // fade (44/47 wrappers clear skip first, so it runs in full).
  s.tick();
  assert.equal(s.isSkipping(), false);
  assert.equal(s.snapshot().wait, 'fade');
  let n = 0;
  while (s.snapshot().wait === 'fade') {
    if (n++ > 30) throw new Error('fade stall after skip');
    s.tick();
  }
  // Op53 stops the skip: acquisition popup waits, flag cleared.
  const v = s.snapshot();
  assert.equal(v.wait, 'popup');
  assert.equal(v.popup.type, 1);
  assert.equal(v.skipping, false);
  assert.equal(s.isSkipping(), false);
});

test('skip finishes the existing camera wait but a new title retains its next-tick barrier', () => {
  // Camera smooth + title + blind, then idle.
  const s = synthSession(synthMap({ funcs: ['', '020a000a001c290a'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().wait, 'title');
  assert.equal(s.snapshot().skipping, true);
  s.tick();
  const v = s.snapshot();
  assert.equal(v.status, 'done');
  assert.equal(v.skipping, false);
});

test('real cold opening preserves each fresh-native image and mode0 sprite skip boundary', () => {
  const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url)));
  const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));
  const s = new GameSession({ mapsJson: maps, spritesJson: sprites });
  s.startNewGame();
  assert.equal(s.wait, 'delay');
  s.setSkipEvent(true);
  // Fresh ARM CPU: the first four skip Renders stop at one new op17;
  // the fifth stops at op21(mode0). No map-load reservation exists yet.
  for (const [offset, wait] of [[9, 'image'], [18, 'image'], [27, 'image'], [51, 'image'], [63, 'animation']]) {
    s.tick();
    assert.equal(s.mapId, 105);
    assert.equal(s.wait, wait);
    assert.equal(s.funcQueue[0].instructions[s.funcQueue[0].pc - 1].offset, offset);
    assert.equal(s.pendingMapId, null);
    assert.equal(s.pendingLoader, null);
    assert.equal(s.skipping, true);
  }
  assert.equal(s.effectSprite.seq, 1);
  assert.equal(s.effectSprite.counter, 0);
  s.tick();
  assert.equal(s.wait, 'image');
  assert.equal(s.effectImage.id, 10);
});

test('new opcode25 under skip reserves its map only after its own completion tick', () => {
  const s = synthSession(synthMap({ funcs: ['', '22011984'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingMapId, 132);
  assert.equal(s.pendingLoader, null);
  assert.equal(s.skipping, true);
});

test('event replacement clears skip before its target dialogue is dispatched', () => {
  const s = synthSession(synthMap({ conds: ['01', '', '02'], funcs: ['', '22011402', '2202'],
    strings: [[1, 'source'], [2, 'target']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'yieldTo');
  s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.rawText, 'target');
  assert.equal(s.skipping, false);
});

// EventMgr_setScreenEffect 0x3827c..0x38288 drops newly skipped out-effects; Approved ROP1-B138 (S04-02) clears covered on skipped in-effects (0x4e7cc, 0x4e85c); Approved ROP1-B346 (S04-V01) applies the OUT arms (0x4e784, 0x4e90c) so a skipped OUT covers the room at the popup and the skipped IN clears it.
for (const opcode of ['29', '2d']) test(`new skipped map effect ${opcode} covers the room at the popup, IN clears it`, () => {
  const outOperand = opcode === '29' ? '69' : '6902';
  const inOperand = opcode === '29' ? '0a' : '0502';
  const s = synthSession(synthMap({ funcs: ['', `2201${opcode}${outOperand}3800022202${opcode}${inOperand}`], strings: [[1, 'a'], [2, 'b']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'popup');
  assert.equal(s.game.covered, true);
  assert.equal(s.game.blind, null);
  assert.equal(s.game.cover, null);
  assert.equal(s.drainEffects().some(e => e.type === 'blind' || e.type === 'cover'), false);
  s.dismissPopup();
  assert.equal(s.wait, 'dialogue');
  s.game.covered = true;
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.game.covered, false);
  assert.equal(s.game.blind, null);
  assert.equal(s.game.cover, null);
});

test('skipping an already running cover-out still completes its covered state', () => {
  const s = synthSession(synthMap({ funcs: ['', '2d6902'] }));
  s.loadMap(900);
  assert.equal(s.wait, 'mapEffect');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.game.covered, true);
});

test('skip-gated inversion and inert opcode still continue before the next barrier', () => {
  const s = synthSession(synthMap({ funcs: ['', '22011b1d370101'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.game.bgInvertCount, 1);
});

for (const pack of [2, 3, 4]) test(`Pack${pack} shared-base skip retains its existing image drain`, () => {
  const s = synthSession(synthMap({ funcs: ['', '22011100002202'], strings: [[1, 'a'], [2, 'b']] }));
  s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.skipping, false);
});

test('skip never produces popups itself and select clears the flag', () => {
  const strings = [[20, 'pick'], [21, 'a'], [22, 'b'], [23, 'c']];
  const s = synthSession(synthMap({ funcs: ['', '3214151617050607'], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'select');
  assert.equal(s.isSkipping(), false);
  s.respondSelect(0);
  assert.equal(s.snapshot().status, 'done');
});

test('cutDelay zeroes an opcode-14 delay for the next tick', () => {
  const s = synthSession(synthMap({ funcs: ['', '0e14'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'delay');
  assert.equal(s.snapshot().delayTicks, 20);
  s.cutDelay();
  const v = s.snapshot();
  assert.equal(v.wait, 'delay'); // completes on the NEXT tick (0x37ea4..0x37ec0)
  assert.equal(v.delayTicks, 0);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

// Regression: the SKIP flag is PER-EVENT (native _bSkipEvent 0x8bbd8,
// cleared by EventMgr_initTemp 0x37fbc..0x37fe0 at ordinary event end).
// It must never survive the drain into room idle (the app render gate and
// the input arbiters hold while snapshot().skipping). A mid-event fade
// finishes in the skip tick (Approved ROP1-B162) instead of stalling.

test('skip-drain to idle clears the flag (text/delay/set event, no select/popup/fade)', () => {
  // op34 text, op14 delay, op58 quest set: ends by plain queue drain.
  const s = synthSession(synthMap({ funcs: ['', '22010e053a0101'], strings: [[1, 'a']] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  s.setSkipEvent(true);
  s.tick();
  const v = s.snapshot();
  assert.equal(v.wait, null);
  assert.equal(v.status, 'done');
  assert.equal(v.skipping, false, 'skip must not persist into room idle');
  assert.equal(s.isSkipping(), false);
});

test('skip pressed repeatedly is idempotent and still terminates at idle', () => {
  const s = synthSession(synthMap({ funcs: ['', '22010e0522020e05'], strings: [[1, 'a'], [2, 'b']] }));
  s.loadMap(900);
  let v = null;
  for (let i = 0; i < 40; i += 1) {
    s.setSkipEvent(true); // repeated presses: idempotent, never blocks
    v = s.tick();
    if (v.wait === null) break;
  }
  assert.equal(v.error ?? null, null); // MAX_AUTO_STEPS budget never tripped
  assert.equal(v.wait, null);
  assert.equal(v.skipping, false);
  // Pressing skip once more at the idle room is cleared by the next tick.
  s.setSkipEvent(true);
  assert.equal(s.tick().skipping, false);
});

test('Approved ROP1-B162: skip pressed mid-fade finishes the fade and ends at idle', () => {
  // op34 text, op47 kind 0 dur 3 fade, op34 text, then EOF -> idle.
  const s = synthSession(synthMap({ funcs: ['', '22012f00032202'], strings: [[1, 'a'], [2, 'b']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick(); // discards the text; the 47 wrapper stops skip; wait='fade'
  assert.equal(s.snapshot().wait, 'fade');
  assert.equal(s.snapshot().skipping, false);
  s.setSkipEvent(true); // press lands DURING the running fade (host API)
  const start = s.snapshot().alpha;
  s.tick();
  // Base stepped once (alpha 22) and stayed on the fade. The port reaches the
  // end alpha and the skip pump discards the following text in this tick.
  assert.equal(s.snapshot().alpha, 255);
  assert.equal(s.snapshot().wait, null);
  assert.equal(s.snapshot().skipping, false);
  assert.ok(s.snapshot().alpha > start);
  let v = null;
  for (let i = 0; i < 60; i += 1) {
    v = s.tick();
    if (v.wait === null) break;
  }
  assert.equal(v.error ?? null, null);
  assert.equal(v.wait, null);
  assert.equal(v.skipping, false, 'the mid-fade press must not strand skip at idle');
});

test('skip pressed mid-fade44 keeps ticking and ends at idle', () => {
  // op34 text, op44 to-scene colored alpha (direction 1), then EOF.
  const s = synthSession(synthMap({ funcs: ['', '22012c0100000000'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick(); // text discarded, op44 wrapper clears skip, wait='fade44'
  assert.equal(s.snapshot().wait, 'fade44');
  s.setSkipEvent(true);
  let v = null;
  for (let i = 0; i < 120; i += 1) {
    v = s.tick();
    if (v.wait === null) break;
  }
  assert.equal(v.error ?? null, null);
  assert.equal(v.wait, null);
  assert.equal(v.skipping, false);
});

test('skip still STOPS at a select wait (flag retained, choice not drained)', () => {
  const strings = [[20, 'pick'], [21, 'a'], [22, 'b'], [23, 'c']];
  const s = synthSession(synthMap({ funcs: ['', '3214151617050607'], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'select'); // the 50/51 wrappers stop skip at setup
  s.setSkipEvent(true); // host forces the flag onto the blocking choice
  const v = s.tick();
  assert.equal(v.wait, 'select');
  assert.equal(v.skipping, true, 'select keeps the skip-stop contract');
  assert.notEqual(v.select, null);
  s.setSkipEvent(false);
  s.respondSelect(1);
  assert.equal(s.snapshot().status, 'done');
});

test('skip at an acquisition popup clears the flag without draining the popup', () => {
  // op53 row 0 value 1 -> profile popup (type 1), interactive.
  const s = synthSession(synthMap({ funcs: ['', '350001'] }));
  s.loadMap(900);
  const shown = s.snapshot();
  assert.equal(shown.wait, 'popup');
  assert.equal(shown.popup.type, 1);
  s.setSkipEvent(true);
  const v = s.tick();
  assert.equal(v.wait, 'popup');
  // EventMgr_movieSkip 0x37bc4 calls EvetMgr_stopSkip 0x35570 even when
  // the ordinary NtPopup arm at 0x37da4 still finds a visible popup.
  assert.equal(v.skipping, false, 'acquisition wait clears skip before polling the popup');
  s.setSkipEvent(false);
  s.dismissPopup();
  assert.equal(s.snapshot().status, 'done');
});

test('skip survives into a terminal handoff: gameover clears the flag', () => {
  // op34 text, op18 gameover id 0: yieldTo fires under skip, the
  // GameOver owner then needs live input.
  const s = synthSession(synthMap({ funcs: ['', '22011200'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  let v = null;
  for (let i = 0; i < 10; i += 1) {
    v = s.tick();
    if (v.wait === 'gameover') break;
  }
  assert.equal(v.wait, 'gameover');
  assert.equal(v.skipping, false, 'skip must not persist into the terminal owner');
});

test('cutDelay is inert outside delay waits and while skipping', () => {
  const strings = [[1, 'a']];
  const s = synthSession(synthMap({ funcs: ['', '22010e05'], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  s.cutDelay();
  assert.equal(s.snapshot().wait, 'dialogue'); // no effect
  s.setSkipEvent(true);
  s.cutDelay(); // no-op while skipping
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.isSkipping(), true);
  s.setSkipEvent(false);
  s.advanceDialogue();
  assert.equal(s.snapshot().wait, 'delay');
});

test('skipped map flash (op48) writes no flash state or effect (setScreenEffect gate 0x3827c)', () => {
  // Native EventMgr_setScreenEffect returns before its setters while
  // skipping (0x3827c..0x38288), and Map_SetEffFlash re-gates at 0x4e998.
  const s = synthSession(synthMap({ funcs: ['', '2201307b'], strings: [[1, 'a']] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.game.flash, null);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.game.flash, null);
  assert.equal(s.drainEffects().some((e) => e.type === 'flash'), false);
});

test('skipped screen shake (op49) writes no shake state or effect (setScreenEffect gate 0x3827c)', () => {
  // Op49 dispatches through the same non-clearing wrapper (0x38a74) into
  // the same gated setScreenEffect, so a skipped shake is equally silent.
  const s = synthSession(synthMap({ funcs: ['', '22013103'], strings: [[1, 'a']] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.game.shake, null);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.game.shake, null);
  assert.equal(s.drainEffects().some((e) => e.type === 'shakeStart'), false);
});
