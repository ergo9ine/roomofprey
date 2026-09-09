/** Actual mounted view/native timer painter, with the existing controlled DOM.
 * No original CPU, physical browser/display or naturally earned route claim.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { mountMiniGame } from '../src/minigames/view.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { timerDigitDraws } from '../src/render/native-hud.js';
import { extractDomHarness } from '../tools/rop-audit/rop1-input-fast-audit.mjs';

const shim = extractDomHarness(readFileSync(new URL('./minigames-view.test.js', import.meta.url), 'utf8'));
const makeSupport = () => vm.runInNewContext(`${shim.source}\n({El,makeDom,clock,byClass})`, { Uint8ClampedArray });
const settleImports = () => new Promise(resolve => setImmediate(resolve));

function fixture(t, { id = 1, remaining = 0, stripPresent = true, stripShape = [107, 11],
  contextPresent = true, workerGlobal = false, observer = null, observe = true, throwDigit = false } = {}) {
  const support = makeSupport();
  const dom = support.makeDom({ rasterSources: new Map(), imageDims: new Map() });
  const old = new Map(['document', 'window', 'Image', 'importScripts'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  Object.assign(globalThis, { document: dom.document, window: dom.window, Image: dom.FakeImage });
  if (workerGlobal) globalThis.importScripts = () => {};
  else delete globalThis.importScripts;
  const clock = support.clock(), calls = [], receipts = [], pauses = [], effects = [], exits = [];
  const create = dom.document.createElement;
  let strip, handle, provided = remaining;
  dom.document.createElement = tag => {
    const el = create(tag);
    if (tag === 'canvas') {
      const getContext = el.getContext.bind(el);
      el.getContext = kind => {
        if (!contextPresent) return null;
        const ctx = getContext(kind);
        if (!ctx || ctx.__timerInstrumented) return ctx;
        ctx.__timerInstrumented = true;
        ctx.canvas = el;
        const drawImage = ctx.drawImage;
        ctx.drawImage = (...args) => {
          calls.push({ kind: 'drawImage', canvas: el, args });
          if (throwDigit && args[0] === strip) throw new Error('controlled digit draw failure');
          return drawImage.apply(ctx, args);
        };
        ctx.fillRect = (...args) => calls.push({ kind: 'fillRect', canvas: el, args });
        ctx.fillText = (...args) => calls.push({ kind: 'fillText', canvas: el, args });
        return ctx;
      };
    }
    return el;
  };
  strip = dom.document.createElement('canvas');
  [strip.width, strip.height] = stripShape;
  const session = new MiniGameSession({ id });
  const container = new support.El('div');
  let providerCalls = 0;
  handle = mountMiniGame(container, { session, now: clock.now, scheduler: clock.scheduler,
    assets: { timerStrip: () => stripPresent ? strip : null },
    timerRemainingMs: () => { providerCalls++; return provided; },
    onTimerPause: x => pauses.push(x), onEffects: x => effects.push(...x), onExit: x => exits.push(x),
    onTimerPaint: observe ? receipt => {
      calls.push({ kind: 'receipt', receipt });
      receipts.push(receipt);
      return observer?.(receipt, handle);
    } : undefined,
  });
  t.after(() => {
    handle.destroy();
    for (const [k, descriptor] of old) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else delete globalThis[k];
    }
  });
  return { handle, session, clock, calls, receipts, strip, pauses, effects, exits, container,
    flushImages: () => dom.flushImages(),
    setRemaining: value => { provided = value; }, providerCalls: () => providerCalls,
    clear: () => { calls.length = 0; receipts.length = 0; } };
}

function assertActualTail(f, receipt, index) {
  assert.equal(receipt.remainingMs, 0);
  assert.equal(receipt.strip, f.strip);
  assert.equal(receipt.stripReady, true);
  assert.equal(receipt.session, f.session);
  assert.equal(receipt.snapshot.id, f.session.id);
  assert.equal(receipt.snapshot.popup, 0);
  assert.ok(receipt.canvas && receipt.canvas.tagName === 'CANVAS');
  const before = f.calls.slice(Math.max(0, index - 8), index);
  assert.equal(before.length, 8);
  const expected = timerDigitDraws(0);
  before.forEach((call, n) => {
    assert.equal(call.kind, 'drawImage');
    assert.equal(call.canvas, receipt.canvas);
    assert.equal(call.args[0], f.strip);
    assert.deepEqual(call.args.slice(1), [expected[n].srcX, 0, 9, 11, expected[n].x, 6, 9, 11]);
  });
}

test('native timer-tail: all seven actual view families notify after eight digit draws with exact objects', async t => {
  for (let id = 0; id <= 6; id++) {
    await t.test(`ID${id}`, async t => {
      const f = fixture(t, { id });
      // Ready injected art has its native painter on the first synchronous
      // update; actual host cold-art readiness is covered separately.
      assert.ok(f.receipts.length >= 1);
      f.calls.forEach((call, i) => { if (call.kind === 'receipt') assertActualTail(f, call.receipt, i); });
      await settleImports();
      f.clear();
      const before = f.session.snapshot(), pending = f.clock.scheduler.pending(), pauses = [...f.pauses];
      f.handle.controller.sync();
      assert.ok(f.receipts.length >= 1);
      f.calls.forEach((call, i) => { if (call.kind === 'receipt') assertActualTail(f, call.receipt, i); });
      assert.deepEqual(f.session.snapshot(), before, 'passive receipt cannot service the session');
      assert.equal(f.clock.scheduler.pending(), pending, 'no extra scheduled frame');
      assert.deepEqual(f.pauses, pauses, 'no new timer pause transition');
      assert.deepEqual(f.effects, []);
      assert.deepEqual(f.exits, []);
    });
  }
});

test('native timer-tail: null/disabled values, image/context absence and malformed strips emit no receipt', async t => {
  const controls = [
    ['null remaining', { remaining: null }], ['undefined remaining', { remaining: undefined }],
    ['NaN remaining', { remaining: NaN }], ['infinite remaining', { remaining: Infinity }],
    ['missing image', { stripPresent: false }], ['wrong image dimensions', { stripShape: [106, 11] }],
    ['null context', { contextPresent: false }],
    ['failed actual digit draw', { throwDigit: true }],
  ];
  for (const [name, options] of controls) await t.test(name, async t => {
    const f = fixture(t, options);
    if (Object.hasOwn(options, 'remaining')) f.setRemaining(options.remaining);
    await settleImports();
    f.clear();
    const before = f.session.snapshot();
    f.handle.controller.sync();
    assert.equal(f.receipts.length, 0);
    assert.deepEqual(f.session.snapshot(), before);
    assert.deepEqual(f.exits, []);
  });
});

test('native timer-tail: an importScripts global cannot disable the statically available painter', t => {
  const f = fixture(t, { workerGlobal: true });
  assert.ok(f.receipts.length >= 1);
  f.calls.forEach((call, i) => { if (call.kind === 'receipt') assertActualTail(f, call.receipt, i); });
});

test('native timer-tail: raw fractional/negative remaining is captured exactly, never host-clamped', async t => {
  const f = fixture(t, { remaining: -0.5 });
  await settleImports();
  f.clear();
  f.handle.controller.sync();
  assert.ok(f.receipts.length > 0);
  assert.ok(f.receipts.every(x => x.remainingMs === -0.5));
  f.setRemaining(1234.75);
  f.clear();
  f.handle.controller.sync();
  assert.ok(f.receipts.every(x => x.remainingMs === 1234.75));
});

test('Approved ROP1-B26 (S09-V01): puzzle timer paints all eight digits at 00:00.00 on overdue frames', async t => {
  // GameFrame_drawTimer 0x3d240 clamped remainingMs to 0 under ROP1-B26.
  const f = fixture(t, { id: 2, remaining: -1000 });
  await settleImports();
  f.clear();
  f.handle.controller.sync();
  assert.ok(f.receipts.length > 0);
  assert.ok(f.receipts.every(receipt => receipt.remainingMs === -1000));
  const digits = f.calls.filter(call => call.kind === 'drawImage' && call.args[0] === f.strip);
  assert.equal(digits.length, 8);
  assert.deepEqual(digits.map(call => call.args[5]), [178, 187, 196, 199, 208, 217, 222, 231]);
  const receiptIndex = f.calls.findIndex(call => call.kind === 'receipt');
  assert.ok(f.calls.indexOf(digits.at(-1)) < receiptIndex);
});

test('native timer-tail: callback destroy stops ID0 shared follow-up paints and scheduled didRender service', async t => {
  let armed = false;
  const f = fixture(t, { id: 0, observer: (_receipt, handle) => { if (armed) { handle.destroy(); return true; } } });
  await settleImports();
  let didRender = 0, ticks = 0;
  const render = f.session.didRender.bind(f.session), tick = f.session.tick.bind(f.session);
  f.session.didRender = (...args) => { didRender++; return render(...args); };
  f.session.tick = (...args) => { ticks++; return tick(...args); };
  armed = true;
  f.clear();
  f.clock.advance(55, 55);
  assert.equal(ticks, 1, 'the existing scheduled Process happens once');
  assert.equal(didRender, 0, 'no ACK service after destroyed paint tail');
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt', 'no shared popup/timer paint after consumption');
  assert.equal(f.clock.scheduler.pending(), 0);
  assert.equal(f.handle.controller.destroyed, true);
  assert.equal(f.container.children.length, 0);
  assert.deepEqual(f.effects, []);
  assert.deepEqual(f.exits, []);
});

test('native timer-tail: explicit true consumes a sync update without duplicate ID0 timer paint', async t => {
  let armed = false;
  const f = fixture(t, { id: 0, observer: () => armed ? true : undefined });
  await settleImports();
  armed = true;
  f.clear();
  const before = f.session.snapshot();
  f.handle.controller.sync();
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt');
  assert.deepEqual(f.session.snapshot(), before);
  assert.deepEqual(f.effects, []);
  assert.deepEqual(f.exits, []);
});

test('native timer-tail: input paint destruction does not forward pause/finish callbacks afterwards', async t => {
  let armed = false;
  const f = fixture(t, { observer: (_receipt, handle) => { if (armed) { handle.destroy(); return true; } } });
  await settleImports();
  armed = true;
  f.clear();
  const pauses = [...f.pauses];
  f.handle.controller.confirm();
  assert.equal(f.session.snapshot().popup, -1, 'the original input itself is retained');
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt');
  assert.deepEqual(f.pauses, pauses, 'no post-paint resume on destroyed owner');
  assert.equal(f.clock.scheduler.pending(), 0);
  assert.deepEqual(f.exits, []);
});

test('native timer-tail: a destroyed view ignores late art resolution and later sync without receipt/paint', async t => {
  const f = fixture(t);
  f.handle.destroy();
  f.clear();
  await settleImports();
  f.flushImages();
  await settleImports();
  assert.equal(f.handle.controller.sync(), null);
  assert.equal(f.receipts.length, 0);
  assert.equal(f.calls.length, 0);
  assert.equal(f.clock.scheduler.pending(), 0);
});

test('native timer-tail: host-inactive paint is disabled without reading timer or emitting a receipt', async t => {
  const f = fixture(t);
  await settleImports();
  f.handle.controller.setActive(false);
  f.clear();
  const reads = f.providerCalls(), before = f.session.snapshot();
  f.handle.controller.sync();
  assert.equal(f.calls.length, 0);
  assert.equal(f.receipts.length, 0);
  assert.equal(f.providerCalls(), reads);
  assert.deepEqual(f.session.snapshot(), before);
  assert.equal(f.clock.scheduler.pending(), 0);
});

test('native timer-tail: observer error propagates without fallback or ACK service', async t => {
  let armed = false;
  const f = fixture(t, { observer: () => { if (armed) throw new Error('controlled observer failure'); } });
  await settleImports();
  let didRender = 0;
  f.session.didRender = () => { didRender++; };
  armed = true;
  f.clear();
  assert.throws(() => f.clock.advance(55, 55), /controlled observer failure/);
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt');
  assert.equal(didRender, 0);
  assert.equal(f.clock.scheduler.pending(), 0);
});

test('native timer-tail: absent vs passive observer preserves final outcome paints/callbacks and does not notify retired owner', async t => {
  // MiniGame_Render 0x54e34 copies its current surface; ID0 branches at 0x55280
  // to the tail at 0x55000..0x55038, calling GameFrame_drawTimer(1) 0x3d240 once.
  // ID0 owns only its persistent wall canvas; no detached-frame repaint occurs.
  // Result popup seeds are narrow legacy lifecycle controls, not solved-game evidence.
  const controls = [
    { outcome: 'success', id: 0, prepare: s => { s.popup = 2; }, finish: c => c.confirm() },
    { outcome: 'failure', id: 0, prepare: s => { s.popup = 3; }, finish: c => c.confirm() },
    { outcome: 'return', id: 3, prepare: s => { s.popup = -1; }, finish: c => c.exit() },
    { outcome: 'timeout', id: 0, prepare: s => { s.popup = -1; }, finish: c => c.timeout() },
  ];
  for (const control of controls) {
    let baseline;
    for (const observe of [false, true]) await t.test(`${control.outcome}/${observe ? 'passive' : 'absent'}`, async t => {
      const f = fixture(t, { id: control.id, observe, remaining: 1234 });
      await settleImports();
      const ownedCanvas = f.handle.currentCanvas();
      assert.ok(ownedCanvas && ownedCanvas.tagName === 'CANVAS');
      control.prepare(f.session);
      f.handle.controller.sync();
      f.clear();
      control.finish(f.handle.controller);
      const digits = f.calls.filter(x => x.kind === 'drawImage' && x.args[0] === f.strip);
      const projection = { outcome: f.exits[0]?.outcome, exits: f.exits.length,
        draws: digits.map(x => x.args.slice(1)), snapshot: f.session.snapshot(),
        pauses: f.pauses, effects: f.effects, pending: f.clock.scheduler.pending() };
      assert.equal(projection.outcome, control.outcome);
      assert.equal(projection.exits, 1);
      assert.equal(projection.pending, 0);
      if (control.id === 0) {
        assert.equal(digits.length, 8, 'exact single-tail digit draw count for ID0');
      } else {
        assert.equal(digits.length, 16, 'legacy retired final paint digit count for ID3');
      }
      assert.ok(digits.every(x => x.canvas === ownedCanvas), 'no detached-frame timer draws');
      if (!observe) baseline = projection;
      else {
        assert.deepEqual(projection, baseline, 'observer presence cannot alter legacy final paint/result');
        if (control.id === 0) {
          assert.equal(f.receipts.length, 1, 'exactly one receipt when observed for ID0');
        }
        const retirementReceiptIndex = f.calls.findIndex(
          x => x.kind === 'receipt'
            && x.receipt.canvas === ownedCanvas
            && x.receipt.snapshot?.result?.outcome === control.outcome
        );
        assert.ok(retirementReceiptIndex >= 0, 'retirement receipt identified by outcome marker on owned canvas');
        assert.equal(f.calls[retirementReceiptIndex].receipt.canvas, ownedCanvas, 'receipt identifies owned canvas');
        const afterReceipt = f.calls.slice(retirementReceiptIndex + 1);
        assert.ok(!afterReceipt.some(x => x.kind === 'receipt'), 'retired owner does not emit another receipt');
        if (control.id === 0) {
          assert.equal(afterReceipt.length, 0, 'no repaint or receipt after ID0 retirement');
        } else {
          assert.ok(afterReceipt.some(x => x.kind === 'drawImage' && x.args[0] === f.strip),
            'legacy non-ID0 retired final paint remains, but it does not emit another live-owner receipt');
        }
      }
      assert.throws(() => f.handle.controller.confirm(), /session complete/);
    });
  }
});
