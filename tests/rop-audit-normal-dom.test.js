// Synthetic DOM/RAF platform qualification and source-only static HTML parsing.
// No actual app, Canvas, game, FP/native guest or browser is executed/imported.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { enhanceNormalDom, dispatchFocusedKey, createSharedFrameQueue, assertFrameOwners,
  inputNodeInfo } from '../tools/rop-audit/rop1-normal-dom.mjs';
import { mountNormalHtml } from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function fixture() {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.id = ''; this.className = ''; this.children = [];
      this._attrs = new Map(); this._listeners = []; this._parent = null; this.style = {};
      this.textContent = ''; this.hidden = false; this.disabled = false;
    }
    addEventListener(type, fn) { this._listeners.push({ type, fn }); }
    removeEventListener(type, fn) { this._listeners = this._listeners.filter(r => r.type !== type || r.fn !== fn); }
  }
  const document = { createElement: tag => new El(tag) }, window = {}, events = [];
  const env = { support: { El }, dom: { document, window } };
  const dom = { ...enhanceNormalDom(env, row => events.push(row)), document };
  return { env, dom, document, window, events, create: dom.create };
}
const event = (type = 'probe', additions = {}) => ({ type, bubbles: true, cancelable: true, ...additions });
const enter = (doc, additions = {}) => dispatchFocusedKey(doc, { type: 'keydown', key: 'Enter', code: 'Enter', ...additions });
function frameFixture(start = 100000) {
  let time = start; const observations = [];
  const clock = { now: () => time, advance(next) { assert.ok(Number.isSafeInteger(next) && next > time); time = next; } };
  return { clock, observations, queue: createSharedFrameQueue({ clock, observe: row => observations.push(row) }) };
}

test('real static HTML preserves hierarchy, initial visibility, canvas tabindex and exact source hash', () => {
  const { dom, document } = fixture(), result = mountNormalHtml(html, dom);
  const canvas = document.getElementById('game'), wrap = canvas.parentElement, main = wrap.parentElement;
  assert.equal(canvas.tagName, 'CANVAS'); assert.equal(wrap.className, 'frame-wrap'); assert.equal(main.tagName, 'MAIN');
  assert.equal(main.className, 'stage'); assert.equal(main.parentElement, document.body);
  assert.deepEqual([canvas.width, canvas.height, canvas.tabIndex, canvas.hidden], [240, 400, 0, false]);
  assert.equal(canvas.getAttribute('tabindex'), '0'); assert.equal(canvas.getAttribute('role'), 'img');
  assert.equal(document.getElementById('panel-minimap').parentElement, main);
  assert.equal(document.getElementById('panel-minigame').parentElement.id, 'panels');
  assert.equal(document.getElementById('btn-start').parentElement.className, 'controls');
  assert.equal(document.getElementById('btn-start').hidden, false);
  for (const id of ['btn-newcycle', 'btn-next', 'btn-title', 'btn-pause', 'btn-bag', 'btn-chars', 'btn-keywords',
    'btn-quicksave', 'btn-minimap', 'inspector', 'panel-choice', 'panel-popup', 'panel-notice', 'panel-minigame',
    'panel-profile', 'panel-inventory', 'panel-transfer', 'panel-chars', 'panel-keywords', 'panel-minimap'])
    assert.equal(document.getElementById(id).hidden, true, id);
  assert.equal(document.getElementById('panel-saves').hidden, false);
  assert.equal(result.html_sha256, sha(html)); assert.equal(new Set(result.ids).size, result.ids.length);
  assert.ok(result.limits.some(line => /not browser/.test(line)));
});

test('real frame-error children and initial data/hidden attributes come from static HTML', () => {
  const { dom, document } = fixture(); mountNormalHtml(html, dom);
  const node = document.getElementById('frame-error');
  assert.equal(node.parentElement.className, 'frame-wrap'); assert.equal(node.hidden, true);
  assert.equal(node.getAttribute('role'), 'alert'); assert.equal(node.getAttribute('aria-live'), 'assertive');
  assert.deepEqual(node.children.map(c => c.tagName), ['P', 'BUTTON', 'BUTTON']);
  assert.notEqual(node.children[0].getAttribute('data-frame-error-text'), null);
  assert.notEqual(node.children[1].getAttribute('data-frame-error-retry'), null);
  assert.notEqual(node.children[2].getAttribute('data-frame-error-continue'), null);
  assert.equal(node.children[1].hidden, false); assert.equal(node.children[2].hidden, true);
  assert.equal(node.children[1].type, 'button'); assert.equal(node.children[2].type, 'button');
  assert.equal(node.children[1].textContent, '다시 불러오기'); assert.equal(node.children[2].textContent, '계속하기');
});

test('duplicate IDs, missing/non-canvas game surface and wrong dimensions reject', () => {
  for (const bad of [html.replace('id="btn-start"', 'id="game"'), html.replace('id="game"', 'id="missing"'),
    html.replace('<canvas ', '<div ').replace('</canvas>', '</div>'), html.replace('width="240"', 'width="241"')])
    assert.throws(() => mountNormalHtml(bad, fixture().dom));
});

test('broken nesting, unclosed static body, missing body and truncated final document reject', () => {
  for (const bad of [html.replace('</main>', '</section>'), html.replace('</main>', ''), html.replace('<body>', ''),
    html.slice(0, html.indexOf('<script')), html.replace(/<\/script>\s*<\/body>\s*<\/html>\s*$/, ''),
    html.replace('</body>', ''), html.replace('</html>', '')]) {
    assert.notEqual(bad, html, 'Negative control must actually change LF or CRLF source');
    assert.throws(() => mountNormalHtml(bad, fixture().dom), 'Incomplete/malformed HTML must not become admitted static DOM');
  }
});

test('frame-error child omission and incorrect panel owner reject', () => {
  for (const bad of [html.replace(/\s*<p data-frame-error-text><\/p>/, ''),
    html.replace('id="panels"', 'id="not-panels"')]) assert.throws(() => mountNormalHtml(bad, fixture().dom));
});

test('capture then target then bubble order keeps original composed ancestry and phases', () => {
  const { document, window, create } = fixture(), parent = create('div', 'p'), target = create('button', 't', parent), seen = [];
  for (const [name, node] of [['window', window], ['document', document], ['body', document.body], ['parent', parent], ['target', target]]) {
    node.addEventListener('probe', e => seen.push([name, 'capture', e.eventPhase, e.target.id]), true);
    node.addEventListener('probe', e => seen.push([name, 'bubble', e.eventPhase, e.target.id]));
  }
  const e = event(); assert.equal(target.dispatchEvent(e), true);
  assert.deepEqual(seen.map(r => r.slice(0, 3)), [
    ['window', 'capture', 1], ['document', 'capture', 1], ['body', 'capture', 1], ['parent', 'capture', 1],
    ['target', 'capture', 2], ['target', 'bubble', 2], ['parent', 'bubble', 3], ['body', 'bubble', 3],
    ['document', 'bubble', 3], ['window', 'bubble', 3],
  ]);
  assert.ok(seen.every(r => r[3] === 't')); assert.deepEqual(e.composedPath(), [target, parent, document.body, document, window]);
  assert.equal(e.currentTarget, null); assert.equal(e.eventPhase, 0);
});

test('stopPropagation and stopImmediatePropagation respect current-target listener ownership', () => {
  const { create } = fixture(), parent = create('div', 'p'), target = create('button', 't', parent), seen = [];
  parent.addEventListener('blocked', e => { seen.push('parent'); e.stopPropagation(); }, true);
  target.addEventListener('blocked', () => seen.push('target'));
  target.dispatchEvent(event('blocked')); assert.deepEqual(seen, ['parent']);
  target.addEventListener('same', e => { seen.push('one'); e.stopPropagation(); }, true);
  target.addEventListener('same', () => seen.push('two'));
  parent.addEventListener('same', () => seen.push('outer'));
  target.dispatchEvent(event('same')); assert.deepEqual(seen, ['parent', 'one', 'two']);
  target.addEventListener('immediate', e => { seen.push('first'); e.stopImmediatePropagation(); });
  target.addEventListener('immediate', () => seen.push('forbidden'));
  target.dispatchEvent(event('immediate')); assert.equal(seen.at(-1), 'first');
});

test('passive and non-cancelable listeners cannot prevent default; active cancelable listener can', () => {
  const { create } = fixture(), target = create('button', 't');
  target.addEventListener('passive', e => e.preventDefault(), { passive: true });
  const passive = event('passive'); assert.equal(target.dispatchEvent(passive), true); assert.equal(passive.defaultPrevented, false);
  target.addEventListener('active', e => e.preventDefault());
  const noncancel = event('active', { cancelable: false }); assert.equal(target.dispatchEvent(noncancel), true);
  const cancel = event('active'); assert.equal(target.dispatchEvent(cancel), false); assert.equal(cancel.defaultPrevented, true);
});

test('once listener retires before recursive dispatch and cleanup survives listener errors', () => {
  const { create } = fixture(), target = create('button', 't'); let calls = 0;
  target.addEventListener('once', () => { calls++; target.dispatchEvent(event('once')); }, { once: true });
  target.dispatchEvent(event('once')); target.dispatchEvent(event('once')); assert.equal(calls, 1);
  target.addEventListener('throw', () => { throw new Error('synthetic listener'); }); const e = event('throw');
  assert.throws(() => target.dispatchEvent(e), /synthetic listener/); assert.equal(e.currentTarget, null); assert.equal(e.eventPhase, 0);
});

test('abort signals reject pre-aborted registration and retire listeners during dispatch', () => {
  const { create } = fixture(), target = create('button', 't'), pre = new AbortController(), live = new AbortController(); let calls = 0;
  pre.abort(); target.addEventListener('probe', () => calls++, { signal: pre.signal });
  target.addEventListener('probe', () => live.abort());
  target.addEventListener('probe', () => calls++, { signal: live.signal });
  target.dispatchEvent(event()); target.dispatchEvent(event()); assert.equal(calls, 0);
});

test('listener identity includes capture, duplicates are ignored and removal requires matching capture', () => {
  const { create } = fixture(), target = create('button', 't'); let calls = 0; const fn = () => calls++;
  target.addEventListener('probe', fn); target.addEventListener('probe', fn, { once: true }); target.addEventListener('probe', fn, true);
  assert.equal(target._listeners.length, 2); target.dispatchEvent(event()); assert.equal(calls, 2);
  target.removeEventListener('probe', fn); target.dispatchEvent(event()); assert.equal(calls, 3);
  target.removeEventListener('probe', fn, true); target.dispatchEvent(event()); assert.equal(calls, 3);
});

test('removing a later listener during dispatch prevents its invocation', () => {
  const { create } = fixture(), target = create('button', 't'), seen = [], later = () => seen.push('later');
  target.addEventListener('probe', () => { seen.push('first'); target.removeEventListener('probe', later); });
  target.addEventListener('probe', later); target.dispatchEvent(event()); assert.deepEqual(seen, ['first']);
});

test('explicit pointer capture retargets move/up once and clears on release without fake compatibility click', () => {
  const { create, dom } = fixture(), target = create('canvas', 't'), other = create('div', 'other'), seen = [];
  for (const type of ['pointermove', 'pointerup', 'click']) target.addEventListener(type, e => seen.push([type, e.target.id]));
  target.setPointerCapture(7); assert.equal(dom.captureCount(), 1); assert.equal(target.hasPointerCapture(7), true);
  other.dispatchEvent(event('pointermove', { pointerId: 7 })); other.dispatchEvent(event('pointerup', { pointerId: 7 }));
  assert.deepEqual(seen, [['pointermove', 't'], ['pointerup', 't']]); assert.equal(dom.captureCount(), 0);
  other.dispatchEvent(event('pointermove', { pointerId: 7 })); assert.equal(seen.length, 2);
  target.setPointerCapture(8); target.releasePointerCapture(8); assert.equal(target.hasPointerCapture(8), false);
  assert.throws(() => target.setPointerCapture(0.5));
});

test('Enter default activation belongs to original keydown target even if focus changes', () => {
  const { create, document } = fixture(), original = create('button', 'original'), next = create('button', 'next'), clicked = [];
  original.addEventListener('keydown', () => next.focus());
  original.addEventListener('click', e => clicked.push([e.target.id, e.detail, e.button]));
  next.addEventListener('click', () => clicked.push(['wrong'])); original.focus();
  const receipt = enter(document);
  assert.deepEqual(clicked, [['original', 0, 0]]); assert.equal(receipt.default_activation.activated, true);
  assert.equal(receipt.target.id, 'original'); assert.equal(receipt.active_after.id, 'next');
});

test('removed/replaced original keydown target never activates a newly focused button', () => {
  const { create, document, events } = fixture(), wrapper = create('div', 'wrapper'), original = create('button', 'original', wrapper), next = create('button', 'next'); let clicked = 0;
  original.addEventListener('keydown', () => { wrapper.remove(); next.focus(); });
  original.addEventListener('click', () => clicked++); next.addEventListener('click', () => clicked++); original.focus();
  const receipt = enter(document);
  assert.equal(clicked, 0); assert.equal(receipt.default_activation.reason, 'original-target-disconnected');
  assert.equal(receipt.original_target_after.connected, false); assert.equal(receipt.active_after.id, 'next');
  assert.ok(events.some(r => r.phase === 'focus-retired-by-removal'));
});

test('prevented, repeated, modified, inert, disabled, keyup and Space input never default-activate', () => {
  for (const [name, prepare, spec] of [
    ['prevented', (b) => b.addEventListener('keydown', e => e.preventDefault()), {}],
    ['repeat', () => {}, { repeat: true }], ['modifier', () => {}, { ctrlKey: true }],
    ['inert', b => b.addEventListener('keydown', () => b.parentElement.setAttribute('inert', '')), {}],
    ['disabled', b => b.addEventListener('keydown', () => { b.disabled = true; }), {}],
    ['keyup', () => {}, { type: 'keyup' }], ['Space', () => {}, { key: ' ', code: 'Space' }],
  ]) {
    const { create, document } = fixture(), parent = create('div', 'p'), button = create('button', 'b', parent); let clicks = 0;
    button.addEventListener('click', () => clicks++); prepare(button); button.focus(); const receipt = enter(document, spec);
    assert.equal(clicks, 0, name); assert.equal(receipt.default_activation.activated, false, name);
  }
});

test('minimal DOM mutations keep ancestry, sibling order, identity and disabled focus guards', () => {
  const { create, document } = fixture(), p = create('div', 'p'), a = create('button', 'a', p), b = create('button', 'b', p), c = create('button', 'c');
  p.insertBefore(c, b); assert.deepEqual(p.children, [a, c, b]); assert.equal(a.nextSibling, c); assert.equal(b.nextSibling, null);
  assert.equal(c.closest('#p'), p); assert.equal(p.querySelector('[id="c"]'), c);
  c.dataset.menuAction = 'fresh'; assert.equal(c.getAttribute('data-menu-action'), 'fresh');
  assert.equal(inputNodeInfo(document, c).node_id, inputNodeInfo(document, c).node_id);
  a.disabled = true; a.focus(); assert.equal(document.activeElement, document.body);
  c.focus(); p.replaceChildren(b); assert.equal(document.activeElement, document.body); assert.equal(c.isConnected, false);
});

test('shared RAF runs one snapshot generation and defers newly registered app/imported callbacks', () => {
  const { queue, clock } = frameFixture(), target = {}, restore = queue.installImportedGlobals(target), seen = [];
  queue.appRequest(t => { seen.push(['app', t]); queue.appRequest(t2 => seen.push(['next-app', t2])); });
  target.requestAnimationFrame(t => { seen.push(['imported', t]); target.requestAnimationFrame(t2 => seen.push(['next-imported', t2])); });
  const first = queue.pulse(100055); assert.equal(clock.now(), 100055);
  assert.deepEqual(seen, [['app', 100055], ['imported', 100055]]); assert.equal(first.ran.length, 2); assert.equal(first.pending.length, 2);
  queue.pulse(100110); assert.deepEqual(seen.slice(2), [['next-app', 100110], ['next-imported', 100110]]);
  assert.deepEqual(queue.pending(), []); restore();
});

test('RAF cancellation before/during the generation prevents cancelled callbacks without replay', () => {
  const { queue } = frameFixture(), target = {}, restore = queue.installImportedGlobals(target), seen = [];
  let imported; queue.appRequest(() => { seen.push('app'); queue.cancel(imported); });
  imported = target.requestAnimationFrame(() => seen.push('forbidden-imported'));
  const retired = queue.appRequest(() => seen.push('forbidden-retired')); queue.cancel(retired);
  const receipt = queue.pulse(100055); assert.deepEqual(seen, ['app']); assert.deepEqual(receipt.cancelled, [imported]);
  queue.pulse(100110); assert.deepEqual(seen, ['app']); restore();
});

test('RAF pulse rejects non-integer, non-finite, same-time and rollback clocks before callbacks', () => {
  const { queue, clock } = frameFixture(); let calls = 0; queue.appRequest(() => calls++);
  for (const bad of [100000, 99999, 100000.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => queue.pulse(bad)); assert.equal(clock.now(), 100000); assert.equal(calls, 0); assert.equal(queue.pending().length, 1);
  }
  queue.pulse(100055); assert.equal(calls, 1);
});

test('imported RAF global descriptors restore exactly including accessor and absent bindings', () => {
  const { queue } = frameFixture(), target = {}, original = () => 7;
  Object.defineProperty(target, 'requestAnimationFrame', { get: () => original, configurable: true, enumerable: true });
  const beforeRequest = Object.getOwnPropertyDescriptor(target, 'requestAnimationFrame'), beforeCancel = Object.getOwnPropertyDescriptor(target, 'cancelAnimationFrame');
  const restore = queue.installImportedGlobals(target);
  assert.equal(typeof target.requestAnimationFrame, 'function'); assert.equal(typeof target.cancelAnimationFrame, 'function');
  restore(); assert.deepEqual(Object.getOwnPropertyDescriptor(target, 'requestAnimationFrame'), beforeRequest);
  assert.deepEqual(Object.getOwnPropertyDescriptor(target, 'cancelAnimationFrame'), beforeCancel); assert.equal(target.requestAnimationFrame, original);
  assert.throws(restore);
});

test('failed imported RAF installation leaves every global descriptor unchanged', () => {
  const { queue } = frameFixture(), target = {}, old = () => 1;
  Object.defineProperty(target, 'cancelAnimationFrame', { value: old, configurable: false, writable: false, enumerable: true });
  const request = Object.getOwnPropertyDescriptor(target, 'requestAnimationFrame'), cancel = Object.getOwnPropertyDescriptor(target, 'cancelAnimationFrame');
  assert.throws(() => queue.installImportedGlobals(target));
  assert.deepEqual(Object.getOwnPropertyDescriptor(target, 'requestAnimationFrame'), request);
  assert.deepEqual(Object.getOwnPropertyDescriptor(target, 'cancelAnimationFrame'), cancel);
});

test('RAF owner assertion rejects duplicates, missing app and unrelated imported generations', () => {
  const { queue } = frameFixture(); assert.throws(() => assertFrameOwners(queue, {}), /app loop generation/);
  queue.appRequest(() => {}); assert.deepEqual(assertFrameOwners(queue, {}), { app: 1, mini: 0 });
  const target = {}, restore = queue.installImportedGlobals(target), id = target.requestAnimationFrame(() => {});
  const mini = { active: true, destroyed: false, finished: false, _frameId: id };
  assert.deepEqual(assertFrameOwners(queue, { mg: { controller: mini } }), { app: 1, mini: 1 });
  assert.throws(() => assertFrameOwners(queue, {}), /mini RAF generation/);
  assert.throws(() => assertFrameOwners(queue, { mg: { controller: { ...mini, _frameId: id + 1 } } }));
  queue.appRequest(() => {}); assert.throws(() => assertFrameOwners(queue, { mg: { controller: mini } }), /app loop generation/);
  queue.clear(); assert.deepEqual(queue.pending(), []); restore();
});
