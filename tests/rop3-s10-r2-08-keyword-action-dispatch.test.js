/** S10-08: Keyword-reference close, confirm and tab keys run before the native frame dispatcher.
 *
 * Native ELF libroomofprey3.arm32:
 *  - KeywordMenu_KeyPressed @0x6b958:
 *    0x6b978-0x6b988 compares _iKeyCode with -9999 and rejects if already occupied.
 *    0x6b9a0 stores _iKeyCode and 0x6b9a8 stores MC_knlCurrentTime.
 *    0x6b9ac-0x6b9b0: jump table branches to pressUDLRKey @0x6baac only for direction keys (-4..-1).
 *    CLR (-16), OK (-5), and tab keys ('1'/'3') return with the action still pending.
 *  - KeywordMenu_KeyReleased @0x6b7ec:
 *    0x6b818-0x6b81c zeroes the time and clears _iKeyCode to -9999.
 *    A key release before KeyProc cancels the pending action.
 *  - KeywordMenu_KeyProc @0x6cdfc:
 *    Frame dispatcher handles CLR at 0x6cff0, OK at 0x6cf6c, and tab keys at 0x6d028,
 *    clearing _iKeyCode back to -9999.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { hostContext, fnSource } from './helpers/host-input-source.js';
import * as NB from '../src/render/rop3/notebook.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: KeywordMenu_KeyPressed latches non-direction keys; KeyReleased cancels; KeyProc executes', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x6b978, 0xe3e03c27, 'KeyPressed: mvn r3, #0x2700'],
    [0x6b97c, 0xe243300e, 'KeyPressed: sub r3, r3, #0xe (-9999)'],
    [0x6b988, 0xe1520003, 'KeyPressed: cmp r2, r3 (check if _iKeyCode occupied)'],
    [0x6b9a0, 0xe5865000, 'KeyPressed: str r5, [r6] (latch key into _iKeyCode)'],
    [0x6b9b0, 0x908ff103, 'KeyPressed: addls pc, pc, r3, lsl #2 (direction jump table)'],
    [0x6b818, 0xe1c040f0, 'KeyReleased: strd r4, r5, [r0] (zero time)'],
    [0x6b81c, 0xe5812000, 'KeyReleased: str r2, [r1] (reset _iKeyCode to -9999)'],
    [0x6b824, 0xea00917b, 'KeyReleased: b 0x8fe18 <stuInitActCode>'],
    [0x6ce40, 0x908ff103, 'KeyProc: addls pc, pc, r3, lsl #2 (KeyProc dispatcher)'],
    [0x6cff0, 0xe59f30a0, 'KeyProc: CLR arm entry'],
    [0x6cf6c, 0xe59f311c, 'KeyProc: OK arm entry'],
    [0x6d028, 0xe59f306c, 'KeyProc: tab arm entry'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function createKeywordHostContext() {
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw } };
  const actions = {
    closed: null,
    viewSet: null,
    tabSwitched: null,
  };
  const context = hostContext(3, {
    performance,
    rop3Shell: { leaf },
    rop3NbHold: null,
    rop3CollHold: null,
    rop3Mini: null,
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    rop3NbPublish: () => {},
    rop3CloseLeaf: (why) => { actions.closed = why; },
    rop3NbSetView: (_l, v) => { actions.viewSet = v; },
    rop3LeafLeftRight: (left) => { actions.tabSwitched = left; },
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  return { context, kw, leaf, actions };
}

test('S10-08: CLR key down latches pending close; release before KeyProc cancels close', () => {
  const { context, actions } = createKeywordHostContext();

  // CLR keydown (-16) returns 'queued' and sets rop3NbHold
  const r = context.rop3NbKey(-16, 'key:Escape');
  assert.equal(r, 'queued', 'CLR keydown returns queued without executing');
  assert.equal(actions.closed, null, 'CLR keydown does not close leaf synchronously');
  assert.notEqual(context.rop3NbHold, null, 'CLR keydown creates hold latch');
  assert.equal(context.rop3NbHold.key, -16);
  assert.equal(context.rop3NbHold.action, 'close');

  // A second key while pending is rejected
  const r2 = context.rop3NbKey(-1, 'key:ArrowUp');
  assert.equal(r2, 'latched', 'second key is rejected while action is pending');

  // Key release before KeyProc clears the latch and cancels the close
  context.rop3NbKeyRelease();
  assert.equal(context.rop3NbHold, null, 'rop3NbKeyRelease clears hold latch');

  // Frame dispatcher (KeyProc) runs: leaf remains open because latch was cleared
  context.rop3NbHoldStep(100);
  assert.equal(actions.closed, null, 'KeyProc does not close leaf after release-before-frame cancellation');
});

test('S10-08: uncancelled CLR, OK, and tab keys execute on KeyProc frame', () => {
  // Test CLR execution on KeyProc frame
  {
    const { context, actions } = createKeywordHostContext();
    context.rop3NbKey(-16, 'key:Escape');
    assert.equal(actions.closed, null);
    context.rop3NbHoldStep(100);
    assert.equal(actions.closed, 'key:-16', 'KeyProc frame executes close when uncancelled');
    assert.equal(context.rop3NbHold, null, 'KeyProc clears hold latch');
  }

  // Test OK execution on KeyProc frame
  {
    const { context, actions } = createKeywordHostContext();
    context.rop3NbKey(-5, 'key:Enter');
    assert.equal(actions.viewSet, null);
    context.rop3NbHoldStep(100);
    assert.equal(actions.viewSet, 'keyworddsc', 'KeyProc frame executes dsc view change when uncancelled');
    assert.equal(context.rop3NbHold, null, 'KeyProc clears hold latch');
  }

  // Test Tab key ('1' = 0x31) execution on KeyProc frame
  {
    const { context, actions } = createKeywordHostContext();
    context.rop3NbKey(0x31, 'key:1');
    assert.equal(actions.tabSwitched, null);
    context.rop3NbHoldStep(100);
    assert.equal(actions.tabSwitched, true, 'KeyProc frame executes tab switch when uncancelled');
    assert.equal(context.rop3NbHold, null, 'KeyProc clears hold latch');
  }
});

test('S10-08: collection tab key 1/3 consumes non-repeat latch on KeyProc frame (native KeyProc 0x6d028 -> -9999)', () => {
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 0, categoryOf: () => 0 });
  let collPublished = 0;
  const context = hostContext(3, {
    rop3: { startPaperMot: () => 0x11 },
    rop3Shell: { collection: { view: 'KeywordMenu', kw } },
    rop3CollHold: null,
    rop3CollPublish: () => { collPublished += 1; },
    rop3CollSetView: () => {},
    rop3CloseCollection: () => 'close',
    rop3WallNow: () => 1000,
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
  });
  vm.runInContext(fnSource('rop3CollHoldStep'), context);
  vm.runInContext(fnSource('rop3CollKey'), context);

  // Press digit '1' in collection: returns 'none' and latches hold
  const latch = NB.nbKeywordLatchAfterPress(kw, 0x31, 1000);
  assert.equal(latch.action, 'none');
  context.rop3CollHold = { ...latch, view: 'KeywordMenu' };

  // While held before KeyProc, another key is refused as latched
  assert.equal(context.rop3CollKey(-16, 'key:Escape'), 'latched');

  // KeyProc frame runs: non-repeat action is consumed and latch cleared (ARM replay -9999)
  context.rop3CollHoldStep(1050);
  assert.equal(context.rop3CollHold, null, 'KeyProc clears non-repeat action latch');

  // Second key can now act even while first key is held
  assert.equal(context.rop3CollKey(-16, 'key:Escape'), 'queued', 'the CLR is accepted after the KeyProc frame (unified S12-06 / S07-R2-07 queued latch)');
});
