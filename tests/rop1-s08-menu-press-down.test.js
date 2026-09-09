/** S08-R3-03: pack-1 Options, Quit and in-game Help hit controls act on DOWN.
 *
 * Native: MainFrame_ElementPointXY 0x4df7c clears the stored point and
 * installs MainFrame_setTouchPoint 0x4df0c as the press callback (first
 * positive-X DOWN latched at 0x4df1c..0x4df34) with MainFrame_NullPoint
 * as release via MainFrame_PointElementAt 0x4da00, so UP/slide-off
 * cannot cancel a delivered press. OptionMenu_OnMsgOpen 0x5a984,
 * QuitMenu_OnMsgMenu 0x5b890 and HelpMenu_OnMsgOpen 0x49bec all tail
 * into ElementPointXY; the next menu Render consumes the point
 * (OptionMenu_checkTouchPoint 0x5a814 reads it at 0x5a83c..0x5a844).
 * The host latch itself (secondaryTouchAt renderPoint, first
 * positive-X wins) is pinned by the render-input tests; this file
 * pins mount delivery: genuine pointerdown reaches onTouch before any
 * release, the detail>=1 compatibility click is inert, and a
 * detail===0 accessible activation still fires exactly once. Mounts
 * without the pack-1 flag stay click-only (packs 2-6 unchanged).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANCEL_ZONE,
  createHelpMenu,
  createMenuOwner,
  createOptionsMenu,
  createQuitMenu,
  mountHelpMenu,
  mountOptionsMenu,
  mountQuitMenu,
  optionRowZone,
  quitRowZone,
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
      getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; },
      fire(type, event = {}) { listeners.get(el)?.[type]?.(event); },
      has(type) { return Boolean(listeners.get(el)?.[type]); },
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

const downAt = (x, y) => ({
  pointerType: 'touch', pointerId: 1, button: 0, clientX: x, clientY: y, detail: 1,
  preventDefault() {}, stopPropagation() {},
});
const compatClick = () => ({ detail: 1, pointerId: 1, preventDefault() {}, stopPropagation() {} });
const a11yClick = () => ({ detail: 0, preventDefault() {}, stopPropagation() {} });

function probe(mount, state, extraActions, downPoint, firstButtonPoint) {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('press-down');
  const touches = [];
  let activations = 0;
  mount(doc, root, state, {
    ...extraActions,
    nativePointerPress: true,
    onNativePointerPress: () => { activations += 1; },
    onTouch: (x, y) => touches.push([x, y]),
  }, owner);
  const wrap = root.children[0];
  assert.equal(wrap.has('pointerdown'), true, 'wrap carries the PointXY press callback');
  assert.equal(wrap.has('pointerup'), false, 'release is NullPoint: no UP handler');
  assert.equal(wrap.style.pointerEvents, 'auto');
  // A real press targets a hit button and bubbles to the wrap; firing
  // the wrap listener is that delivered DOWN, while still held.
  wrap.fire('pointerdown', downAt(...downPoint));
  assert.deepEqual(touches, [downPoint], 'DOWN delivers its point before release');
  assert.equal(activations, 1);
  // Slide-off / release produce no click: nothing more arrives, and the
  // DOWN point already delivered stays delivered.
  buttons()[0].fire('click', compatClick());
  assert.deepEqual(touches, [downPoint], 'compatibility click is inert');
  // Keyboard/screen-reader activation (detail===0) fires once, at the
  // button's own native zone point.
  buttons()[0].fire('click', a11yClick());
  assert.deepEqual(touches, [downPoint, firstButtonPoint], 'accessible activation retained');
  // Detached/unmounted press handlers never deliver.
  return { wrap, touches, owner };
}

test('S08-R3-03 options: DOWN delivers, compat click inert, detail=0 retained', () => {
  const owner = createMenuOwner('options-press-state');
  const state = createOptionsMenu({
    options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 0, owner,
  });
  let backs = 0;
  const zone = optionRowZone('ingame', 0);
  const { wrap, touches } = probe(
    (doc, root, s, a, o) => mountOptionsMenu(doc, root, s, a, o),
    state, { onBack: () => { backs += 1; } }, [80, 125], [zone.x + 1, zone.y + 1]);
  assert.equal(backs, 0);
  // Cancel/back zone DOWN also goes through the PointXY owner on press.
  wrap.fire('pointerdown', downAt(CANCEL_ZONE.x + 5, CANCEL_ZONE.y + 5));
  assert.deepEqual(touches.at(-1), [CANCEL_ZONE.x + 5, CANCEL_ZONE.y + 5]);
  assert.equal(backs, 0, 'back fires through Render point consumption, not eagerly');
});

test('S08-R3-03 quit: DOWN delivers, compat click inert, detail=0 retained', () => {
  const owner = createMenuOwner('quit-press-state');
  const state = createQuitMenu({ selectedIndex: 0, owner });
  const zone = quitRowZone(0);
  const { wrap, touches } = probe(
    (doc, root, s, a, o) => mountQuitMenu(doc, root, s, a, o, null),
    state, { onCancel: () => assert.fail('cancel must travel the touch path') },
    [70, 125], [zone.x + 1, zone.y + 1]);
  wrap.fire('pointerdown', downAt(CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1));
  assert.deepEqual(touches.at(-1), [CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1]);
});

test('S08-R3-03 in-game help: DOWN delivers, compat click inert, detail=0 retained', () => {
  const owner = createMenuOwner('help-press-state');
  const state = createHelpMenu({ topic: 0, phase: 'ingame', owner, renderCached: true });
  let eager = 0;
  const { wrap, touches } = probe(
    (doc, root, s, a, o) => mountHelpMenu(doc, root, s, a, o),
    state,
    {
      onTopicLeft: () => { eager += 1; }, onTopicRight: () => { eager += 1; },
      onPrevPage: () => { eager += 1; }, onNextPage: () => { eager += 1; },
      onClose: () => { eager += 1; },
    },
    [70, 125], [67, 123]);
  assert.equal(eager, 0, 'cached help never fires eager fallbacks');
  wrap.fire('pointerdown', downAt(160, 125));
  assert.deepEqual(touches.at(-1), [160, 125]);
});

test('S08-R3-03 mounts without the pack-1 flag stay click-only', () => {
  for (const [mount, state] of [
    [(doc, root, s, a, o) => mountOptionsMenu(doc, root, s, a, o),
      createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame' })],
    [(doc, root, s, a, o) => mountQuitMenu(doc, root, s, a, o, null), createQuitMenu({})],
    [(doc, root, s, a, o) => mountHelpMenu(doc, root, s, a, o),
      createHelpMenu({ topic: 0, phase: 'ingame' })],
  ]) {
    const { doc, root, buttons } = stubDoc();
    const touches = [];
    mount(doc, root, state, {
      onTouch: (x, y) => touches.push([x, y]), onBack: () => {}, onCancel: () => {},
      onTopicLeft: () => touches.push(['topic-left']), onTopicRight: () => touches.push(['topic-right']),
      onPrevPage: () => touches.push(['prev']), onNextPage: () => touches.push(['next']),
      onClose: () => touches.push(['close']),
    }, null);
    const wrap = root.children[0];
    assert.equal(wrap.has('pointerdown'), false);
    wrap.fire('pointerdown', downAt(80, 125));
    assert.deepEqual(touches, []);
    buttons()[0].click();
    assert.equal(touches.length, 1, 'legacy click activation unchanged');
  }
});
