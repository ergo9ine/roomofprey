import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { setSwitchKeyword } from '../src/game/state.js';

// Approved ROP1-B227 (S01-V01): the APK's EventMgr_movieSkip 0x37a5c slots
// 23/24/53/56 branch to 0x37bc4, call EvetMgr_stopSkip 0x35570 and return 0;
// EventMgr_tickMovie's 0x37d88 then uses its ordinary NtPopup arm (0x37da4),
// so a '#' in that one-frame yield was silently discarded. The port now keeps
// the skip, ends the one-frame wait, consumes a pending popup acknowledgement
// and continues the ordinary skip drain (pack 1 only).
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const entry = ast.body.map(n => n.declaration ?? n)
  .find(n => n.type === 'FunctionDeclaration' && n.id.name === 'skipEntryAllows');
const skipEntry = pack => vm.runInNewContext(`(${source.slice(entry.start, entry.end)})`, {
  GAME_PACK: { id: pack }, isRoomIdle: snap => snap.wait === null && snap.queue.length === 0,
});

// INT-06: EventMgr_isSelectPopup 0x35554..0x35560 excludes phase0;
// KeyPressed 0x379b4..0x379c4 independently tests the live NtPopup bit.
// Both entry rules must survive the S24-10 / S05-V05 integration.
test('INT-06: one skip predicate admits final choice phase0 and closed acquisition popups', () => {
  const allows = skipEntry(1);
  const choice = { id: 7, phase: 0, closed: false, detached: false };
  const snap = { wait: 'select', select: { id: 7 }, queue: [{}] };
  assert.equal(allows(snap, choice), true);
  for (const phase of [1, 8, 9]) assert.equal(allows(snap, { ...choice, phase }), false);
  assert.equal(allows(snap, { ...choice, id: 8 }), false);
  assert.equal(allows(snap, { ...choice, detached: true }), false);
  assert.equal(allows(snap, { ...choice, closed: true }), false);
  assert.equal(allows({ wait: 'popup', popup: null, select: null, queue: [{}] }), true);
  assert.equal(allows({ wait: 'popup', popup: { type: 0 }, select: null, queue: [{}] }), false);
});

function fixture(command, { keyword = 0, pack = 1 } = {}) {
  const map = { id: 900, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: command + '0e0a' }] },
    strings: { entries: [] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const s = new GameSession(context);
  setSwitchKeyword(s.game, 0, keyword);
  s.loadMap(900);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.drainEffects();
  return { s, context };
}

for (const [name, command, keyword] of [
  ['23 item rejected', '17c8', 0], ['24 item rejected', '18c8c9ca', 0],
  ['53 unchanged', '350000', 0], ['53 updated without popup', '350002', 0],
  ['56 unchanged', '380000', 0], ['56 updated without popup', '380001', 0],
  ['56 already acquired', '380000', 3],
]) {
  test(`S24-10 / Approved ROP1-B227: SKIP in ${name} yield keeps skipping and drops the following delay`, () => {
    const { s } = fixture(command, { keyword });
    assert.equal(s.wait, 'yield');
    assert.equal(skipEntry(1)(s.snapshot()), true);
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.skipping, false, 'the skip ends with the event, not by stopSkip');
    assert.equal(s.wait, null);
    assert.equal(s.delayTicks, 0, 'the skip zeroes the ten-tick delay instead of granting it');
    assert.equal(s.snapshot().status, 'done');
  });
}

for (const [opcode, command] of [[23, '1700'], [24, '18000102'], [53, '350001'], [56, '380002']]) {
  test(`S24-10 / Approved ROP1-B227: opcode ${opcode} closed popup consumes its acknowledgement and keeps skipping`, () => {
    const { s } = fixture(command);
    assert.equal(s.wait, 'popup');
    assert.equal(skipEntry(1)(s.snapshot()), false, 'visible acquisition owns input');
    s.requestPopupDismiss(() => true);
    assert.equal(s.popup, null);
    // KeyPressed 0x379b4 checks isNtPopup, not the interpreter's curFunc.
    assert.equal(skipEntry(1)(s.snapshot()), true, 'closed descriptor admits #');
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.skipping, false, 'the skip ends with the event, not by stopSkip');
    assert.equal(s.popup, null, 'skip must not restore the closed popup');
    assert.equal(s.hasPendingNativeWaitAck(), false);
    assert.equal(s.wait, null);
    assert.equal(s.delayTicks, 0, 'the skip zeroes the ten-tick delay instead of granting it');
    assert.equal(s.snapshot().status, 'done');
  });
}

test('S24-10: stale popup acknowledgement still restores its own descriptor', () => {
  const { s } = fixture('1700');
  let current = true;
  s.requestPopupDismiss(() => current);
  current = false;
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.skipping, false);
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.type, 0);
  assert.equal(s.delayTicks, 0);
});

test('S24-10 / Approved ROP1-B227: yield identity survives checkpoint restoration', () => {
  const { s, context } = fixture('350000');
  const restored = GameSession.deserialize(JSON.parse(JSON.stringify(s.serialize())), context);
  restored.setSkipEvent(true);
  restored.tick();
  assert.equal(restored.skipping, false);
  assert.equal(restored.wait, null);
  assert.equal(restored.delayTicks, 0);
});

// Approved ROP1-B227 (S01-V01): the APK's EventMgr_movieSkip 0x37bc4 called
// EvetMgr_stopSkip 0x35570 for a pending opcode-56 yield, so a '#' after the
// shipped opening 56(3..7,1) was dropped before tutorials34/35 (39(34),
// 39(35)). The port keeps that skip: one '#' at 56(3,1) consumes the
// remaining silent keyword yields and the tutorials, and stops only at the
// next acquisition 56(47,2), which still calls EvetMgr_stopSkip 0x35570 in
// the 56(x,2) arm 0x381e0 and is shown interactively.
test('S19-03 / Approved ROP1-B227: shipped opening keyword yield keeps SKIP through tutorials34/35', () => {
  const context = {
    mapsJson: JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url))),
    spritesJson: JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))),
  };
  const s = new GameSession(context);
  s.startNewGame({ route: 1 });
  const pending = () => {
    const entry = s.funcQueue[0];
    return entry?.instructions[entry.pc - 1];
  };
  for (let frame = 0; frame < 2000; frame++) {
    if (s.mapId === 106 && s.wait === 'yield' && pending()?.opcode === 56
      && pending().operands[0] === 3) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick();
    s.didRender();
  }
  assert.equal(s.mapId, 106);
  assert.equal(s.wait, 'yield');
  assert.equal(pending().opcode, 56);
  assert.deepEqual([...pending().operands], [3, 1]);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'popup', 'the skip carries through 56(4..7,1) and tutorials 34/35');
  assert.equal(pending().opcode, 56);
  assert.deepEqual([...pending().operands], [47, 2]);
  assert.equal(s.popup.type, 2);
  assert.equal(s.skipping, false, 'the acquisition calls EvetMgr_stopSkip, so the popup is interactive');
  s.requestPopupDismiss(() => true);
  s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.textId, 36, 'tutorials 34/35 were skipped; 36 is the next text');
});

test('S24-10: unrelated image yield still drains under SKIP', () => {
  const { s } = fixture('110000');
  assert.equal(s.wait, 'image');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.delayTicks, 0);
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S24-10: shared-base pack ${pack} retains its prior yield drain`, () => {
    const { s } = fixture('350000', { pack });
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.wait, null);
    assert.equal(s.delayTicks, 0);
    assert.equal(skipEntry(pack)({ wait: 'popup', popup: null, select: null, queue: [{}] }), false);
  });
}
