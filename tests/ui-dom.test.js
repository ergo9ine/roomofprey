/** Faithful-DOM harness for panel remounting (real Element semantics).
 *
 * The previous stub hid the `clear()` defect: real DOM
 * `Element.remove()` takes no argument and removes the element itself,
 * so `while (el.firstChild) el.remove(el.firstChild)` loops forever on
 * any non-empty panel. This harness reproduces real semantics and proves
 * remounting terminates with only fresh content.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clear,
  h,
  mountChoice,
  mountInventory,
  mountPopup,
} from '../src/ui/panels.js';

/** Faithful fake Element: parent-linked children, real remove() semantics. */
function fakeElement(tag, withReplaceChildren) {
  const el = {
    tag,
    children: [],
    parent: null,
    attrs: {},
    listeners: {},
    textContent: '',
    hidden: false,
    disabled: false,
    append(...nodes) {
      for (const node of nodes) {
        if (node === null || node === undefined) continue;
        node.parent = el;
        el.children.push(node);
      }
      return el.children[el.children.length - 1];
    },
    appendChild(node) { return el.append(node); },
    // Real semantics: removes THIS element from its parent, ignores args.
    remove(..._ignored) {
      if (el.parent) el.parent.removeChild(el);
    },
    removeChild(child) {
      const at = el.children.indexOf(child);
      if (at === -1) throw new Error('NotFoundError');
      el.children.splice(at, 1);
      child.parent = null;
      return child;
    },
    setAttribute(key, value) { el.attrs[key] = value; },
    addEventListener(kind, fn) { el.listeners[kind] = fn; },
    get firstChild() { return el.children.length > 0 ? el.children[0] : null; },
    get childElementCount() { return el.children.length; },
  };
  if (withReplaceChildren) {
    el.replaceChildren = (...nodes) => {
      for (const child of [...el.children]) el.removeChild(child);
      el.append(...nodes);
    };
  }
  return el;
}

const fakeDoc = (withReplaceChildren) => ({
  createElement: (tag) => fakeElement(tag, withReplaceChildren),
  createTextNode: (text) => {
    const node = fakeElement('#text', withReplaceChildren);
    node.text = text;
    return node;
  },
});

/** Text dump without following parent links (parent cycles). */
function dumpText(node) {
  const parts = [];
  const walk = (current) => {
    if (typeof current.textContent === 'string' && current.textContent) parts.push(current.textContent);
    if (typeof current.text === 'string' && current.text) parts.push(current.text);
    for (const child of current.children ?? []) walk(child);
  };
  walk(node);
  return parts.join(' ');
}

const inventoryModel = (names) => ({
  entries: names.map((name, slot) => ({ slot, type: slot, name, dsc: `${name} 설명` })),
  selectedType: -1,
  selectedSlot: -1,
  capacity: 15,
  occupied: names.length,
});

for (const withReplaceChildren of [false, true]) {
  const mode = withReplaceChildren ? 'replaceChildren' : 'removeChild fallback';
  test(`clear() empties a non-empty panel and terminates (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const panel = doc.createElement('section');
    mountInventory(doc, panel, inventoryModel(['가', '나']), {});
    assert.ok(panel.childElementCount > 0);
    clear(panel);
    assert.equal(panel.childElementCount, 0);
    assert.equal(panel.firstChild, null);
  });

  test(`remount replaces stale content instead of looping (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const panel = doc.createElement('section');
    mountInventory(doc, panel, inventoryModel(['낡음']), {});
    mountInventory(doc, panel, inventoryModel(['새것']), {});
    const dump = dumpText(panel);
    assert.ok(dump.includes('새것'));
    assert.ok(!dump.includes('낡음'));
  });

  test(`choice and popup remount cleanly (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const panel = doc.createElement('section');
    mountChoice(doc, panel, {
      body: '첫번째?',
      options: [{ index: 0, labelText: '예', questId: 1 }],
    }, {});
    mountChoice(doc, panel, {
      body: '두번째?',
      options: [{ index: 0, labelText: '아니오', questId: 2 }],
    }, {});
    const dump = dumpText(panel);
    assert.ok(dump.includes('두번째?') && !dump.includes('첫번째?'));
    mountPopup(doc, panel, { type: 0, heading: 'H', subject: 'S', text: 'T' }, {});
    assert.ok(dumpText(panel).includes('H'));
  });

  test(`h() appends text nodes and elements (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const el = h(doc, 'p', {}, ['hello', h(doc, 'strong', { text: 'world' })]);
    assert.equal(el.childElementCount, 2);
  });
}

test('clear() rejects missing elements', () => {
  assert.throws(() => clear(null), TypeError);
});
