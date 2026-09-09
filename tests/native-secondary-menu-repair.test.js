/** Repair regressions: owner identity, positioned mounts, painter strictness, native boundaries. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import {
  CANCEL_ZONE,
  advanceOwner,
  buildCharacterRows,
  characterListTouch,
  createCharacterDetail,
  createCharacterList,
  createHelpMenu,
  createKeywordDetail,
  createKeywordMenu,
  createMenuOwner,
  createOptionsMenu,
  isLiveFor,
  optionApplyIntents,
  optionsKey,
  optionsTouch,
  restampState,
  keywordDetailKey,
  keywordKey,
  mountCharacterDetail,
  mountCharacterList,
  mountHelpMenu,
  mountKeywordDetail,
  mountKeywordMenu,
  mountOptionsMenu,
  optionsSaveIntent,
  withOwner,
} from '../src/ui/native-secondary-menu.js';
import {
  characterListPlan,
  createRecordingAdapter,
  helpPlan,
  keywordMenuPlan,
  optionsPlan,
  paintPlan,
} from '../src/render/native-secondary-menu.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', import.meta.url), 'utf8'),
).entries.map((e) => e.text);

/** Stub document Nintendo enough for positioned mounts (style + listeners). */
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
    doc: { createElement: makeEl, createTextNode: (t) => ({ text: t }) },
    root,
    clickAll() {
      const out = [];
      const walk = (el) => {
        if (el && typeof el.click === 'function' && el.tag === 'button') out.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

function charFixture() {
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2; s[5] = 2; s[8] = 1; s[9] = 1; s[10] = 1;
  return s;
}

test('owner tokens are opaque and single-active across reopen', () => {
  const a = createMenuOwner('first');
  const b = createMenuOwner('second');
  assert.notEqual(a.id, b.id);
  const rows = buildCharacterRows(charFixture(), catalogs);
  const plan1 = (() => {
    const st = createCharacterList({ rows, revision: 0, owner: a });
    assert.equal(st.ownerId, a.id);
    return st;
  })();
  assert.ok(isLiveFor(plan1, a));
  assert.ok(!isLiveFor(plan1, b));
  assert.ok(!isLiveFor(plan1, 0)); // token plans never match bare numbers
  a.detach();
  assert.ok(!isLiveFor(plan1, a)); // detached owner goes stale
});

test('host advances and stamps per transition; components never auto-invalidate', () => {
  const owner = createMenuOwner('advance');
  assert.equal(owner.revision, 0);
  const rows = buildCharacterRows(charFixture(), catalogs);
  const s0 = createCharacterList({ rows, revision: 0, owner });
  // A same-owner content transition preserves revision unless stamped.
  const moved = characterListTouch(s0, 175, 200).state;
  assert.equal(moved.ownerRevision, 0);
  assert.ok(isLiveFor(characterListPlan(moved), owner)); // NOT auto-stale: host must stamp
  // Explicit host protocol: advance per selection/content, restamp, paint live.
  advanceOwner(owner);
  assert.equal(owner.revision, 1);
  const stamped = restampState(moved, owner);
  assert.equal(stamped.ownerRevision, 1);
  assert.ok(isLiveFor(characterListPlan(stamped), owner));
  assert.ok(!isLiveFor(characterListPlan(s0), owner)); // pre-advance plan is now stale
  assert.throws(() => advanceOwner({}), TypeError);
  assert.throws(() => restampState(moved, {}), TypeError);
  owner.detach();
  assert.throws(() => advanceOwner(owner), Error);
});

test('production persistence uses full snapshots, never the null-options shape', () => {
  const endings = [1, 0, 0];
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings, phase: 'ingame', selectedRow: 0, revision: 1 });
  for (const key of [-4, -3]) {
    const out = optionsKey(state, key);
    for (const intent of out.effect.intents.filter((i) => i.type === 'options-save')) {
      assert.ok(Array.isArray(intent.options) && intent.options.length === 5);
    }
  }
  const touch = optionsTouch(state, 100, 125); // selected row0 zone cycles right
  for (const intent of touch.effect.intents.filter((i) => i.type === 'options-save')) {
    assert.ok(Array.isArray(intent.options) && intent.options.length === 5);
  }
  const commit = optionsKey(state, -16);
  assert.ok(Array.isArray(commit.effect.options) && commit.effect.options.length === 5);
  // The bare helper's null-options shape is compatibility-only.
  const bare = optionApplyIntents(0, 5, endings);
  assert.equal(bare.find((i) => i.type === 'options-save').options, null);
});

test('paintPlan requires the live owner; legacy numbers only match ownerless plans', () => {
  const rows = buildCharacterRows(charFixture(), catalogs);
  const owner = createMenuOwner('paint');
  const st = createCharacterList({ rows, revision: 0, owner });
  const plan = characterListPlan(st);
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, owner), 'painted');
  assert.equal(paintPlan(adapter, plan, createMenuOwner('other')), 'stale');
  assert.equal(paintPlan(adapter, plan, 0), 'stale');
  const legacy = characterListPlan(createCharacterList({ rows, revision: 4 }));
  assert.equal(paintPlan(adapter, legacy, 4), 'painted');
  assert.equal(paintPlan(adapter, legacy, 5), 'stale');
});

test('mounts are native-positioned hit-only controls with unmount guards', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('mount');
  const rows = buildCharacterRows(charFixture(), catalogs);
  const state = createCharacterList({ rows, revision: 0, owner });
  let touches = 0;
  let cancelled = 0;
  const handle = mountCharacterList(doc, root, state, {
    onTouch: () => { touches += 1; },
    onCancel: () => { cancelled += 1; },
  }, owner);
  const layer = root.children[0];
  // Shared projection: the leaf stage fills the stretched layer.
  assert.equal(layer.style.width, '100%');
  assert.equal(layer.style.height, '100%');
  const rowBtn = layer.children.find((c) => c.attrs['data-row'] === '0');
  // Character row 0 is [68,120,92,11] in logical px.
  assert.deepEqual(
    [rowBtn.style.left, rowBtn.style.top, rowBtn.style.width, rowBtn.style.height],
    [`${(68 / 240) * 100}%`, `${(120 / 400) * 100}%`, `${(92 / 240) * 100}%`, `${(11 / 400) * 100}%`],
  );
  assert.equal(rowBtn.style.color, 'transparent'); // no visible duplicate text
  assert.ok(String(rowBtn.attrs['aria-label']).includes('character row 0'));
  rowBtn.click();
  assert.equal(touches, 1); // single activation
  handle.unmount();
  rowBtn.click();
  assert.equal(touches, 1); // detached listener never refires
  assert.equal(root.children.length, 0);
  void cancelled;
});

test('detached owner suppresses retained callbacks (deferred-callback race)', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('retained');
  const rows = buildCharacterRows(charFixture(), catalogs);
  const state = createCharacterList({ rows, revision: 0, owner });
  let touches = 0;
  mountCharacterList(doc, root, state, { onTouch: () => { touches += 1; } }, owner);
  const rowBtn = root.children[0].children.find((c) => c.attrs['data-row'] === '0');
  owner.detach(); // close/reopen replaces the owner before the deferred tap
  rowBtn.click();
  assert.equal(touches, 0);
});

test('detail mounts expose an exclusive full-screen dismiss surface', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('detail');
  const detail = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs, revision: 0, owner });
  let closed = 0;
  mountCharacterDetail(doc, root, detail, { onClose: () => { closed += 1; } }, owner);
  const full = root.children[0].children.find((c) => c.attrs['data-action'] === 'detail-any-touch');
  assert.deepEqual([full.style.left, full.style.top, full.style.width, full.style.height], ['0%', '0%', '100%', '100%']);
  full.click();
  assert.equal(closed, 1);
  // Keyword detail has the same explicit exclusive surface.
  const { root: root2, doc: doc2 } = stubDoc();
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const kd = createKeywordDetail({ id: cat1[0], keywordState: 3, catalogs, revision: 0, owner });
  let kclosed = 0;
  mountKeywordDetail(doc2, root2, kd, { onClose: () => { kclosed += 1; } }, owner);
  root2.children[0].children.find((c) => c.attrs['data-action'] === 'detail-any-touch').click();
  assert.equal(kclosed, 1);
});

test('help mount uses only native arrow zones, scrollbar halves, and cancel', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('help');
  const state = createHelpMenu({ topic: 2, phase: 'ingame', revision: 0, owner });
  assert.ok(state.pageCount > 1);
  let left = 0;
  let right = 0;
  let prev = 0;
  let next = 0;
  mountHelpMenu(doc, root, state, {
    onTopicLeft: () => { left += 1; },
    onTopicRight: () => { right += 1; },
    onPrevPage: () => { prev += 1; },
    onNextPage: () => { next += 1; },
  }, owner);
  const actions = root.children[0].children.map((c) => c.attrs['data-action']);
  assert.ok(!actions.some((a) => String(a).startsWith('help-topic-') && a !== 'help-topic-left' && a !== 'help-topic-right'));
  assert.ok(actions.includes('help-topic-left') && actions.includes('help-topic-right'));
  assert.ok(actions.includes('help-page-up') && actions.includes('help-page-down'));
  const leftBtn = root.children[0].children.find((c) => c.attrs['data-action'] === 'help-topic-left');
  // In-game help arrow zone is [66,122,15,15] in logical px.
  assert.deepEqual([leftBtn.style.left, leftBtn.style.top], [`${(66 / 240) * 100}%`, `${(122 / 400) * 100}%`]); // in-game arrow rect
  leftBtn.click();
  assert.equal(left, 1);
  void right; void prev; void next;
});

test('cached Help positioned controls send raw points without eager actions', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('cached-help');
  const state = createHelpMenu({ topic: 0, phase: 'ingame', owner, renderCached: true });
  const points = [];
  let eager = 0;
  const handle = mountHelpMenu(doc, root, state, {
    onTouch: (x, y) => points.push([x, y]),
    onTopicLeft: () => { eager += 1; },
    onTopicRight: () => { eager += 1; },
    onPrevPage: () => { eager += 1; },
    onNextPage: () => { eager += 1; },
    onClose: () => { eager += 1; },
  }, owner);
  const buttons = root.children[0].children.filter((c) => c.attrs['data-action']);
  assert.equal(buttons.length, 5);
  for (const button of buttons) button.click();
  assert.equal(eager, 0);
  assert.equal(points.length, 5);
  assert.deepEqual(points.slice(0, 2), [[67, 123], [157, 123]]);
  for (let i = 0; i < buttons.length; i++) {
    assert.deepEqual(points[i], [
      Math.round(parseFloat(buttons[i].style.left) * 240 / 100) + 1,
      Math.round(parseFloat(buttons[i].style.top) * 400 / 100) + 1,
    ]);
  }
  handle.unmount();
  for (const button of buttons) button.click();
  assert.equal(points.length, 5);
});

test('keyword mount positions categories and 12x14 cells, no scrollbar control', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('kw');
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = new Array(80).fill(0);
  for (const id of cat1.slice(0, 30)) st[id] = 2;
  const state = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', revision: 0, owner });
  mountKeywordMenu(doc, root, state, {}, owner);
  const actions = root.children[0].children.map((c) => c.attrs['data-action']);
  assert.ok(!actions.some((a) => String(a).includes('scroll')));
  const cell = root.children[0].children.find((c) => c.attrs['data-action'] === 'keyword-select' || c.attrs['data-action'] === 'keyword-confirm');
  // Keyword cells keep the exact 12x14 hit extents, projected.
  assert.deepEqual([cell.style.width, cell.style.height], [`${(12 / 240) * 100}%`, `${(14 / 400) * 100}%`]);
});

test('painter expands structured ops and fails loudly on missing content', () => {
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', revision: 3 });
  const plan = optionsPlan(state, RTCM);
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 3), 'painted');
  // A body without drawable items is never a successful paint.
  assert.throws(() => paintPlan(adapter, { kind: 'x', ownerId: null, ownerRevision: 3, ops: [{ op: 'body-lines', lines: [] }] }, 3), /drawable/);
  // Unknown ops (including the old bare locked-ending marker) throw.
  assert.throws(() => paintPlan(adapter, { kind: 'x', ownerId: null, ownerRevision: 3, ops: [{ op: 'locked-ending' }] }, 3), /unknown op/);
  // Missing text pen throws instead of silently skipping values.
  const { text, ...rest } = adapter;
  void text;
  assert.throws(() => paintPlan(rest, plan, 3), /adapter.text required/);
});

test('options-save intents always carry complete snapshots', () => {
  const save = optionsSaveIntent([5, 0, 0, 3, 0], [1, 2, 3]);
  assert.deepEqual([...save.options], [5, 0, 0, 3, 0]);
  assert.deepEqual([...save.endings], [1, 2, 3]);
  assert.ok(Object.isFrozen(save.options) && Object.isFrozen(save.endings));
});

test('withOwner stamps tokens; CANCEL_ZONE matches the native contract', () => {
  const owner = createMenuOwner('stamp');
  const rows = buildCharacterRows(charFixture(), catalogs);
  const st = withOwner(createCharacterList({ rows }), owner, 2);
  assert.equal(st.ownerId, owner.id);
  assert.equal(st.ownerRevision, 2);
  assert.ok(isLiveFor(st, owner) === false); // token revision is 0, stamp is 2
  assert.deepEqual(CANCEL_ZONE, { x: 188, y: 368, w: 50, h: 30 });
  assert.ok(typeof characterListTouch === 'function');
  assert.ok(typeof keywordDetailKey === 'function');
  assert.ok(typeof keywordKey === 'function');
  assert.ok(typeof mountOptionsMenu === 'function');
  assert.ok(typeof keywordMenuPlan === 'function');
  assert.ok(typeof helpPlan === 'function');
});
