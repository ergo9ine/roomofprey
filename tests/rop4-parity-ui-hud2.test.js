/** Pack-4 native-parity pins - the parts of the in-game HUD (GameFrame UI scene 0) beyond the side bar / system menu
 *  (tests/rop4-parity-ui-hud.test.js): the stopwatch GameData::DrawTimer @0x92214 (and the name of a non-hero user @0x96544), the held item
 *  (Item::DrawItemIcon @0xa3f1c over comp 6 @0x96508, SetDeliveryUI @0x94884, the hand / item switch GameFrame::ChangeCursorType @0x949b8 ->
 *  Cursor::ChangeCursor @0x5e360), the collect popup (SetCollectPopup @0x95d6c / DrawCollectPopup @0x9544c / SkipCollectPopup @0x953f4: a
 *  free-running card, NOT a modal) and the quick-save hold of comp 16 (Touch_Proc @0x94ca8 -> UI_OnSpriteEndFrame @0x96ff8 ->
 *  ChangeFrame(2, 13)). Scripted sessions of the SHIPPED GameFrame under Unicorn (tools/rop-audit/rop4-ui-hud2-cpu.py ->
 *  tests/fixtures/rop4-parity-ui/hud2-<scenario>.json) replayed frame by frame against src/ui/rop4/frames/gamehud.js (+ collectpopup.js,
 *  src/game/rop4/cursortype4.js): draw list, requests, GameFrame cells, UI component table, cursor cells.
 *
 *  Native facts these scenarios pin (and the pre-audit port got wrong): the collect popup never holds the script (EventMgr::TickMovie case
 *  48 @0x871d0 polls EvtPopup::IsEvtPopup @0x7e904, true only for an EvtPopup of kind 0, which no item / keyword / profile op raises);
 *  UI_DrawChangeIcon @0x94b64 (comp 7) draws in state 3 whether or not an item is held. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT, loadDef } from './helpers/rop4-ui-assets.js';
import { GH_CONTAINERS, GH_TIMER_DEF, GH_TIMER_IMG, GH_QSAVE_COMP, GH_QSAVE_HOLD } from '../src/ui/rop4/frames/gamehud.js';
import { CP_DEF, CP_IMG } from '../src/ui/rop4/frames/collectpopup.js';
import { spriteResource } from '../src/render/rop4/uisprite.js';
import { makeHud2Host, replayHud2, cells } from './helpers/rop4-hud2-host.js';
import { timerParts } from '../src/ui/rop4/frames/gamehud.js';
import { isItemCursor4, changeCursor4, changeHandCursor4 } from '../src/game/rop4/cursortype4.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui');
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `hud2-${n}.json`), 'utf8'));
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 900), want: JSON.stringify(b.want).slice(0, 300) }));

const SCENARIOS = fs.readdirSync(FIX).filter((f) => f.startsWith('hud2-') && f.endsWith('.json') && f !== 'hud2-strings.json').map((f) => f.slice(5, -5)).sort();

test('the oracle scenarios are present', () => {
  assert.ok(SCENARIOS.length >= 40, SCENARIOS.join(','));
});

for (const name of SCENARIOS) {
  test(`hud2_${name}`, () => {
    const doc = load(name);
    const host = makeHud2Host(doc.meta);
    const bad = replayHud2(doc, host);
    assert.deepEqual(report(bad), []);
  });
}

test('the page-side lift of a full ring hold is GameFrame::Touch_Proc @0x94dac-@0x94dc8: the oracle frame after the release', () => {
  const doc = load('qs_release_late');
  const at = doc.trace.findIndex((e) => e.in && e.in[0] === 'release'); // [+0x96] == 0x19, the fill running ([+0x95] == 1)
  const host = makeHud2Host(doc.meta);
  assert.deepEqual(report(replayHud2({ ...doc, trace: doc.trace.slice(0, at) }, host)), []);
  assert.equal(host.hud.qhold, GH_QSAVE_HOLD);
  assert.equal(host.hud.liftCancelsHold(), true, 'InitSaveFrame @0x94dbc, no room release');
  host.touchInitAll(); // Touch_InitTouchAll @0x94dc8
  const draws = host.step();
  assert.deepEqual(host.takeRequests(), []);
  const next = doc.trace[at + 1];
  assert.deepEqual(cells(host.hud), next.k);
  assert.deepEqual(JSON.parse(JSON.stringify(host.hud.ui.state())).comps[GH_QSAVE_COMP], next.u.comps[GH_QSAVE_COMP]);
  assert.deepEqual(JSON.parse(JSON.stringify(draws)), next.d);
  // a short ring press keeps its count: the room release arm (@0x94d78-@0x94d84) runs no InitSaveFrame
  const short = load('qs_short_hold');
  const h2 = makeHud2Host(short.meta);
  assert.deepEqual(report(replayHud2(short, h2)), []);
  const count = h2.hud.qhold;
  assert.ok(count > 0 && count < GH_QSAVE_HOLD);
  assert.equal(h2.hud.liftCancelsHold(), false);
  assert.equal(h2.hud.qhold, count);
});

test('QuickSave over the ring: its lift is swallowed ([+0x95] 2 -> 3), NormalSave_Free switches the ring off, nothing re-fires', () => {
  const doc = load('qs_hold');
  const refire = ({ lift, free }) => {
    const host = makeHud2Host(doc.meta);
    assert.deepEqual(report(replayHud2(doc, host)), []);
    assert.deepEqual([host.hud.quit, host.cVar.f10], [2, 0], 'UI_OnSpriteEndFrame(16, 2): [+0x95] := 2, [_cVar+0x10] := 0, ChangeFrame(2, 13)');
    host.framemgrProc(); // the QuickSave frame (an inert stand-in here) goes over the GameFrame
    host.takeRequests();
    if (lift) {
      assert.equal(host.hud.quickSaveLiftSwallowed(0), true, 'QuickSave::Touch_Proc @0xc5b0c-@0xc5b10');
      assert.equal(host.hud.quit, 3);
      assert.equal(host.hud.quickSaveLiftSwallowed(0), false, 'only while [+0x95] == 2');
      host.touchInitAll(); // Touch_InitTouchAll @0xc5b18
    }
    if (free) {
      host.hud.normalSaveFree(0);
      assert.deepEqual([host.hud.quit, host.hud.UI_GetComponentActivated(GH_QSAVE_COMP)], [0, 0], 'NormalSave_Free @0xc5980 / @0xc5998');
    }
    host.changeFrame(3, 0); // QuickQuit's ChangeFrame(3, 2): back onto the GameFrame
    host.framemgrProc();
    host.takeRequests();
    for (let i = 0; i < 120; i += 1) {
      host.step();
      if (host.takeRequests().some((r) => r[0] === 'ChangeFrame' && r[1] === 2 && r[2] === 13)) return i + 1;
    }
    return 0;
  };
  assert.equal(refire({ lift: true, free: true }), 0, 'the lift swallowed + NormalSave_Free: no second ChangeFrame(2, 13)');
  assert.ok(refire({ lift: true, free: false }) > 0, 'without NormalSave_Free comp 16 replays action 0 then 2 and asks again');
  assert.ok(refire({ lift: false, free: true }) > 0, 'a finger still down charges the ring again (the press latch, @0x94e3c-@0x94e5c)');
  const other = makeHud2Host(doc.meta);
  replayHud2(doc, other);
  assert.equal(other.hud.quickSaveLiftSwallowed(2), false, 'only mode 0 swallows (@0xc5acc-@0xc5ad4)');
});

test('cursor cell functions: ChangeCursor(false) is hand <-> item only with an item, never on the foot arrow (@0x5e360)', () => {
  const c = { type: 0, item: -1, show: true, footPrev: 0x64 };
  changeCursor4(c, false);
  assert.equal(c.type, 0, 'no item: the modulus is 1');
  c.item = 5;
  changeCursor4(c, false); assert.equal(c.type, 1);
  changeCursor4(c, false); assert.equal(c.type, 0);
  changeCursor4(c, true); assert.equal(c.type, 1, 'dir true steps forward');
  c.type = 2;
  changeCursor4(c, false); assert.equal(c.type, 2, 'the foot arrow keeps its type');
  c.type = 1; c.show = false;
  changeCursor4(c, false); assert.equal(c.type, 1, 'a hidden cursor ([+0x24] = 0) ignores it');
  c.show = true; c.type = 2; c.footPrev = 1;
  assert.equal(isItemCursor4(c), true, 'the foot arrow raised over an item cursor still counts');
  changeHandCursor4(c);
  assert.deepEqual([c.type, c.item], [0, -1], 'ChangeHandCursor forgets the item');
});

test('the stopwatch digits: hours stripped, MM:SS.CC (@0x923f0-0x92520)', () => {
  assert.deepEqual(timerParts(200000), { m10: 0, m1: 3, s10: 2, s1: 0, c10: 0, c1: 0 });
  assert.deepEqual(timerParts(3725000 + 5), { m10: 0, m1: 2, s10: 0, s1: 5, c10: 0, c1: 0 });
  assert.deepEqual(timerParts(-5), { m10: 0, m1: 0, s10: 0, s1: 0, c10: 0, c1: 0 }, 'a negative remainder reads as 0 (@0x92934)');
});

test('the browser preload list covers every container the HUD sprites draw (a lazily-read test host hides a missing one: df2121_0 was caught by the headless run)', () => {
  for (const [def, img] of [[CP_DEF, CP_IMG], [GH_TIMER_DEF, GH_TIMER_IMG]]) {
    for (const name of spriteResource(loadDef(def), img).containers) assert.ok(GH_CONTAINERS.includes(name), `${name} of def 0x${def.toString(16)} is preloaded`);
  }
});
