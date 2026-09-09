/** QuitMenu leaf: four native rows, selection, effects, plan, mount. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANCEL_ZONE,
  QUIT_ROW_COUNT,
  QUIT_ROW_ORIGIN,
  QUIT_ROW_PITCH,
  QUIT_ROW_ZONE,
  QUIT_TEXT_IDS,
  QUIT_UNDERLINE,
  createMenuOwner,
  createQuitMenu,
  quitKey,
  quitRowOrigin,
  quitRowZone,
  quitTouch,
  mountQuitMenu,
} from '../src/ui/native-secondary-menu.js';
import {
  createRecordingAdapter,
  paintPlan,
  quitMenuPlan,
} from '../src/render/native-secondary-menu.js';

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

// Approved ROP1-B381 (S08-02) retarget: production quitRowLabels() now serves spaced rows.
const RTCM = ['게임 복귀', '저장하기', '도움말', '게임 종료'];

test('quit geometry matches the contract', () => {
  assert.equal(QUIT_ROW_COUNT, 4);
  assert.deepEqual({ ...QUIT_ROW_ORIGIN }, { x: 67, y: 120 });
  assert.equal(QUIT_ROW_PITCH, 20);
  assert.deepEqual({ ...QUIT_ROW_ZONE }, { w: 50, h: 18 });
  assert.deepEqual([...QUIT_TEXT_IDS], [0, 1, 2, 3]);
  assert.deepEqual({ ...QUIT_UNDERLINE }, { child: 3, dx: 0, dy: 10, anchor: 9 });
  assert.deepEqual({ ...quitRowOrigin(0) }, { x: 67, y: 120 });
  assert.deepEqual({ ...quitRowOrigin(3) }, { x: 67, y: 180 });
  assert.deepEqual({ ...quitRowZone(2) }, { x: 67, y: 160, w: 50, h: 18 });
  assert.throws(() => quitRowOrigin(4), RangeError);
});

test('quit state validates selection', () => {
  const s = createQuitMenu({ selectedIndex: 2 });
  assert.equal(s.kind, 'quit-menu');
  assert.equal(s.selectedIndex, 2);
  assert.equal(s.rows.length, 4);
  assert.throws(() => createQuitMenu({ selectedIndex: 4 }), RangeError);
  assert.throws(() => quitKey({ kind: 'char-list' }, 5), TypeError);
});

test('quit keys wrap rows; ok runs the row; cancel returns to the overview', () => {
  let s = createQuitMenu({ selectedIndex: 0 });
  let r = quitKey(s, 8);
  assert.equal(r.state.selectedIndex, 1);
  assert.equal(r.effect, null);
  r = quitKey(r.state, -1);
  assert.equal(r.state.selectedIndex, 0);
  r = quitKey(r.state, 2);
  assert.equal(r.state.selectedIndex, 3);
  r = quitKey(r.state, 8);
  assert.equal(r.state.selectedIndex, 0);
  s = createQuitMenu({ selectedIndex: 2 });
  assert.deepEqual(quitKey(s, 5).effect, { type: 'quit-action', index: 2 });
  assert.deepEqual(quitKey(s, -5).effect, { type: 'quit-action', index: 2 });
  assert.deepEqual(quitKey(s, -16).effect, { type: 'close', reason: 'notebook-overview' });
  assert.equal(quitKey(s, 99).effect, null);
});

test('quit touch is select-then-confirm with cancel as overview return', () => {
  let s = createQuitMenu({ selectedIndex: 0 });
  let r = quitTouch(s, 70, 145);
  assert.equal(r.state.selectedIndex, 1);
  assert.equal(r.effect, null);
  r = quitTouch(r.state, 70, 145);
  assert.deepEqual(r.effect, { type: 'quit-action', index: 1 });
  r = quitTouch(s, CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
  r = quitTouch(s, 5, 5);
  assert.equal(r.effect, null);
});

test('quit plan paints four labels with the selected underline', () => {
  const s = createQuitMenu({ selectedIndex: 1 });
  const plan = quitMenuPlan(s, RTCM);
  assert.equal(plan.kind, 'quit-menu');
  const texts = plan.ops.filter((o) => o.op === 'text').map((o) => o.text);
  assert.deepEqual(texts, RTCM);
  assert.deepEqual(plan.ops.filter((o) => o.op === 'text').map((o) => [o.x, o.y]), [[67, 120], [67, 140], [67, 160], [67, 180]]);
  const marks = plan.ops.filter((o) => o.op === 'image');
  assert.equal(marks.length, 2); // one underline + cancel glyph
  assert.deepEqual([marks[0].art, marks[0].child, marks[0].x, marks[0].y, marks[0].anchor], ['p/RMGM', 3, 67, 150, 9]);
  assert.throws(() => quitMenuPlan(s, ['a']), TypeError);
  const live = createMenuOwner('quit-paint');
  const stamped = { ...plan, ownerId: live.id, ownerRevision: live.revision };
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, stamped, live), 'painted');
  assert.ok(adapter.calls.some((c) => c.pen === 'image' && c.art === 'p/RMGM' && c.child === 3));
  live.detach();
  assert.equal(paintPlan(adapter, stamped, live), 'stale');
});

test('quit mount offers four row zones plus cancel with owner guard', () => {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('quit-mount');
  const s = createQuitMenu({ selectedIndex: 0 });
  const touched = [];
  let cancelled = 0;
  const handle = mountQuitMenu(doc, root, s, {
    onTouch: (x, y) => touched.push([x, y]),
    onCancel: () => { cancelled += 1; },
  }, owner, RTCM);
  const btns = buttons();
  assert.equal(btns.length, 5);
  assert.deepEqual(btns.slice(0, 4).map((b) => b.attrs['aria-label']), RTCM);
  assert.deepEqual(btns.slice(0, 4).map((b) => b.attrs['data-action']), ['quit-confirm', 'quit-select', 'quit-select', 'quit-select']);
  btns[1].click();
  assert.deepEqual(touched, [[68, 141]]);
  owner.detach();
  btns[2].click();
  assert.deepEqual(touched, [[68, 141]]);
  handle.unmount();
  assert.equal(root.children.length, 0);
  assert.equal(cancelled, 0);
});
