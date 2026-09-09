import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadFunctions, loadExpressions } from './helpers/host-input-source.js';

// Execute src/app.js routeCanvasPointer and gameStep with the shipped opening.
const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url)));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));
function openingHost(pack = 1) {
  const h = makeS05TouchHost({ pack });
  const session = new GameSession({ mapsJson, spritesJson });
  session.startNewGame({ route: 0 });
  session.gamePack = { ...session.gamePack, id: pack };
  Object.assign(h.c, { session, lastSnap: session.snapshot(), lastGeometry: null, lastMapId: 105 });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['isLeftSoftkeyPoint', 'eventZoneTapDecision']);
  return { ...h, session };
}

// MainFrame_setTouchPoint 0x4df20/0x4df24 keeps the first positive X.
// EventMgr_Render 0x39744 calls checkTouchPoint before tickEvent 0x396a8;
// checkTouchPoint 0x357b4..0x357b8 resets the one serviced point.
test('S19-02: two admitted opening presses service only the first at the event frame', () => {
  const h = openingHost();
  h.tap(120, 200); h.tap(220, 390);
  assert.equal(h.session.delayTicks, 5, 'PointPressed only stores coordinates');
  assert.equal(h.session.skipping, false, 'the second point cannot enter SKIP');
  h.step();
  assert.equal(h.session.skipping, false);
  assert.equal(h.session.effectSprite.id, 1, 'OK cuts the initial delay before the same frame ticks it');
  assert.equal(h.session.delayTicks, 5, 'the next authored delay retains its full duration');
  assert.equal(h.session.nativeEventPoint, null);
});

// MainFrame_checkPointSoftKey1 0x4dbcc and EventMgr_KeyPressed
// 0x37994..0x379b0 reject '*' (0x2a). Approved ROP1-B92 (S05-16): the port
// lets that tap fall through to the ordinary OK instead of consuming it.
test('S19-02: a first left-softkey point still excludes the second SKIP point', () => {
  const h = openingHost();
  h.tap(20, 390); h.tap(220, 390); h.step();
  assert.equal(h.session.skipping, false);
  assert.equal(h.session.effectSprite.id, 1, 'the left-zone tap is the ordinary OK');
  assert.equal(h.session.delayTicks, 5);
});

// Approved ROP1-B20 (S06-07): X == 0 is queued and not replaceable by subsequent taps.
test('Approved ROP1-B20 (S06-07): X zero is queued and not replaceable by subsequent SKIP point', () => {
  const h = openingHost();
  h.tap(0, 200); h.tap(220, 390);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.session.skipping, false, 'the second point cannot enter SKIP');
  assert.equal(h.session.effectSprite.id, 1, 'first point at X=0 is serviced');
  assert.equal(h.session.nativeEventPoint, null);
});

test('S19-02: the serviced slot accepts a point on the following event frame', () => {
  const h = openingHost();
  h.tap(20, 390); h.step();
  assert.equal(h.session.effectSprite.id, 1, 'the left-zone tap advances');
  h.tap(120, 200);
  assert.equal(h.session.delayTicks, 5);
  h.step();
  assert.equal(h.session.skipping, false);
  assert.equal(h.session.effectSprite.id, 1);
});

test('S19-02: a superseded host request cannot service an opening point', () => {
  const h = openingHost();
  h.tap(120, 200); h.c.request += 1; h.step();
  assert.equal(h.session.delayTicks, 4);
  assert.equal(h.session.effectSprite, null);
  assert.equal(h.session.nativeEventPoint, null);
});

test('S19-02: other packs retain immediate event touch routing', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = openingHost(pack);
    h.tap(120, 200);
    assert.equal(h.session.delayTicks, 0, `pack ${pack}`);
    h.tap(220, 390);
    assert.equal(h.session.skipping, true, `pack ${pack}`);
  }
});
