/**
 * S22-10 — a Timeline/Keyword release also discards another contact's queued act.
 *
 * MainFrame_PointRelease @0x6dae4 dispatches KeyReleased(50) for a vertical
 * hold. TimeLine_KeyReleased @0x53f2c clears _lMouseCTime, writes -9999 to
 * _iKeyCode and tails to stuInitActCode @0x8fe18; KeywordMenu_KeyReleased
 * @0x6b7ec does the same. That clears the ONE shared stu act slot, so a
 * second contact's DOWN stored for the next Render (MainFrame_setTouchPoint
 * @0x6e0f4) is lost. The following Render therefore leaves the row selection
 * unchanged. This is the shipped behaviour; the port reproduces it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { hostContext, fnSource } from './helpers/host-input-source.js';

test('S22-10 a Timeline vertical release clears the queued second contact', () => {
  const leaf = { kind: 'timeline', nb: { view: 'timeline' } };
  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: { paper: { paperMot: 0x0d } } },
    rop3Mini: null,
    rop3NbHold: { key: -2, t0: 1000, view: 'timeline' },
    rop3ShellPendingTap: { menu: { paper: { paperMot: 0x0d } }, leaf, gen: 0, act: 15035, lx: 17, ly: 282 },
  });
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  vm.runInContext(fnSource('rop3DeliverTouchUp'), context);

  assert.equal(context.rop3DeliverTouchUp({ id: 1, x: 223, y: 277 }), true, 'PointRelease delivers to the active owner');
  assert.equal(context.rop3NbHold, null, 'the vertical hold clears');
  assert.equal(context.rop3ShellPendingTap, null, 'stuInitActCode @0x8fe18 clears the stored act of the other contact');
});

test('S22-10 KeyReleased clears the stored act as well as the raw-key latch', () => {
  const leaf = { kind: 'keyword', nb: { view: 'keyword' } };
  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: { paper: { paperMot: 0x0d } } },
    rop3NbHold: { key: -2, t0: 1000, view: 'keyword' },
    rop3ShellPendingTap: { menu: { paper: { paperMot: 0x0d } }, leaf, gen: 0, act: 15035, lx: 17, ly: 282 },
  });
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  context.rop3NbKeyRelease();
  assert.equal(context.rop3NbHold, null, 'KeywordMenu_KeyReleased @0x6b818 clears _iKeyCode/_lMouseCTime');
  assert.equal(context.rop3ShellPendingTap, null, 'stuInitActCode @0x8fe18 clears the stored act');
});

test('S22-10 the deferred shell tap produced by the pointer path is discarded', () => {
  const menu = { paper: { paperMot: 0x0d } };
  const leaf = { kind: 'timeline', nb: { view: 'timeline' }, touchGen: 0 };
  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { menu, leaf },
    rop3Mini: null,
    rop3NbHold: { key: -2, t0: 1000, view: 'timeline' },
    rop3ShellPendingTap: null,
    rop3LeafBankAct: () => ({ act: 15035, page: 13 }),
  });
  vm.runInContext(fnSource('rop3DeferShellTap'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  vm.runInContext(fnSource('rop3DeliverTouchUp'), context);

  assert.equal(context.rop3DeferShellTap(17, 282), 'queued', 'the second DOWN is stored for the Render tail');
  assert.equal(context.rop3ShellPendingTap.act, 15035, 'MainFrame_PointPress @0x6e498 stores the act');
  context.rop3DeliverTouchUp({ id: 1, x: 223, y: 277 });
  assert.equal(context.rop3ShellPendingTap, null, 'the release clears the stored act before the Render consumes it');
});

test('S22-10 the collection KeywordMenu release clears its queued tap', () => {
  const cs = { view: 'KeywordMenu', kw: {} };
  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { collection: cs },
    rop3Mini: null,
    rop3CollHold: { key: -2, t0: 1000, view: 'KeywordMenu' },
    rop3CollTapPending: { cs, lx: 20, ly: 40, view: 'KeywordMenu', page: 8 },
  });
  vm.runInContext(fnSource('rop3CollKeyRelease'), context);
  context.rop3CollKeyRelease();
  assert.equal(context.rop3CollHold, null);
  assert.equal(context.rop3CollTapPending, null, 'KeywordMenu_KeyReleased @0x6b824 clears stuInitActCode');
});
