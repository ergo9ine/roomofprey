/** R24: QuitMenu cancel returns to the notebook overview, never to the game.
 *
 * Native: QuitMenu_KeyPressed 0x5bc00 -> GMenuFrame_isBackGameMenuTab
 * 0x3afbc re-installs the notebook overview owner (GMenuFrame_SetElementFunc
 * 0x3af28) on cancel; only QuitMenu_Select(0) 0x5b9c8 (row 0 '게임복귀'
 * confirmed) calls GMenuFrame_Finalize 0x3b140. Cancel covers key -16,
 * Escape (host secondaryCancel), the (188,368,50,30) cancel zone and the
 * mounted cancel button; all emit { type: 'close',
 * reason: 'notebook-overview' } exactly like the character/keyword leaves.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANCEL_ZONE,
  createQuitMenu,
  quitKey,
  quitRowZone,
  quitTouch,
  mountQuitMenu,
  createMenuOwner,
} from '../src/ui/native-secondary-menu.js';

function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      removeEventListener(type) {
        if (listeners.has(el)) delete listeners.get(el)[type];
      },
      click() { listeners.get(el)?.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl },
    root,
    buttons() {
      const out = [];
      const walk = (el) => {
        if (el && el.tag === 'button') out.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

test('quit cancel key (-16) returns to the notebook overview, selection kept', () => {
  const s = createQuitMenu({ selectedIndex: 2 });
  const r = quitKey(s, -16);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
  assert.equal(r.state.selectedIndex, 2);
});

test('quit cancel touch zone returns to the notebook overview', () => {
  const s = createQuitMenu({ selectedIndex: 1 });
  const r = quitTouch(s, CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
  assert.equal(r.state.selectedIndex, 1);
});

test('only row 0 confirm takes the game-return path', () => {
  const s = createQuitMenu({ selectedIndex: 0 });
  assert.deepEqual(quitKey(s, 5).effect, { type: 'quit-action', index: 0 });
  const other = createQuitMenu({ selectedIndex: 3 });
  assert.deepEqual(quitKey(other, -5).effect, { type: 'quit-action', index: 3 });
  // Selected-row touch confirms the row action, never a close.
  const zone = quitRowZone(0);
  assert.deepEqual(quitTouch(s, zone.x + 1, zone.y + 1).effect, { type: 'quit-action', index: 0 });
});

test('mounted cancel button travels the cancel-zone touch path, not row 0', () => {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('quit-cancel-mount');
  const s = createQuitMenu({ selectedIndex: 0 });
  const touched = [];
  let cancelled = 0;
  mountQuitMenu(doc, root, s, {
    onTouch: (x, y) => touched.push([x, y]),
    onCancel: () => { cancelled += 1; },
  }, owner, null);
  const btns = buttons();
  assert.equal(btns.length, 5);
  btns[4].click();
  assert.deepEqual(touched, [[CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1]]);
  assert.equal(cancelled, 0);
  // That touch resolves to the overview close, like every other leaf.
  const r = quitTouch(s, touched[0][0], touched[0][1]);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
});

test('mounted cancel button falls back to onCancel without a touch dispatcher', () => {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('quit-cancel-fallback');
  const s = createQuitMenu({ selectedIndex: 0 });
  let cancelled = 0;
  mountQuitMenu(doc, root, s, { onCancel: () => { cancelled += 1; } }, owner, null);
  buttons()[4].click();
  assert.equal(cancelled, 1);
});
