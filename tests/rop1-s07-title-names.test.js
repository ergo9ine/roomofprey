/** S07-01: pack-1 title accessibility names carry only what the frame shows.
 * TitleFrame_Render 0x5de7c draws only "1.0.0" and the touch prompt
 * "계속 하시려면 화면을 터치해주세요!" (drawn prompt also in
 * src/render/title.js); MenuFrame_Render 0x5208c / NewGame_Render 0x5a3f0
 * draw sprites only; KeywordDscMenu_Render 0x4bf34 ending-detail mode draws
 * the grid, description and cancel icon. None of "타이틀 메뉴",
 * "타이틀: 계속하려면 활성화", "확인: 엔딩 목록으로" exists in the ELF.
 * Packs 2-6 keep the old sentences.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNativeTitleMenu,
  describeControls,
  mountNativeTitleMenu,
} from '../src/ui/native-title-menu.js';

function makeElement(tag) {
  const el = {
    tag,
    children: [],
    parent: null,
    parentNode: null,
    attrs: {},
    listeners: {},
    style: {},
    textContent: '',
    setAttribute(key, value) { el.attrs[key] = String(value); },
    getAttribute(key) { return el.attrs[key] ?? null; },
    removeAttribute(key) { delete el.attrs[key]; },
    addEventListener(kind, fn) { el.listeners[kind] = fn; },
    removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
    append(...nodes) {
      for (const node of nodes) {
        node.parent = el;
        el.children.push(node);
      }
    },
    appendChild(node) { el.append(node); return node; },
    removeChild(child) {
      const at = el.children.indexOf(child);
      if (at === -1) throw new Error('NotFoundError');
      el.children.splice(at, 1);
      child.parent = null;
      return child;
    },
    contains(node) { return node === el || el.children.includes(node); },
    get firstChild() { return el.children[0] ?? null; },
  };
  return el;
}

function fakeDocument() {
  const doc = {
    activeElement: null,
    createElement: (tag) => makeElement(tag),
    createTextNode: (text) => ({ text, children: [] }),
  };
  return doc;
}

function fakeContainer() {
  return makeElement('div');
}

function controller(packId) {
  return createNativeTitleMenu({
    hasCheckpoint: false,
    endings: [],
    packId,
    createdAt: 0,
    now: () => 60_000,
  });
}

test('S07-01: pack-1 title dismiss is named with the drawn prompt', () => {
  const controls = describeControls({ view: 'title', packId: 1 });
  assert.equal(controls.length, 1);
  assert.equal(controls[0].id, 'title-any');
  assert.equal(controls[0].label, '계속 하시려면 화면을 터치해주세요!');
});

test('S07-01: pack-1 ending-detail dismiss uses the sibling "닫기" convention', () => {
  const controls = describeControls({ view: 'ending-detail', packId: 1 });
  assert.equal(controls.length, 1);
  assert.equal(controls[0].id, 'ending-detail-ok');
  assert.equal(controls[0].label, '닫기');
});

test('S07-01: packs 2-6 keep the old sentences', () => {
  assert.equal(
    describeControls({ view: 'title', packId: 2 })[0].label,
    '타이틀: 계속하려면 활성화',
  );
  assert.equal(
    describeControls({ view: 'ending-detail', packId: 2 })[0].label,
    '확인: 엔딩 목록으로',
  );
});

test('S07-01: pack-1 stage exposes no menu role/label on any view', () => {
  const doc = fakeDocument();
  const container = fakeContainer();
  const ctrl = controller(1);
  const mounted = mountNativeTitleMenu(doc, container, ctrl);
  const stage = mounted.element;
  assert.equal(stage.attrs['data-native-title-menu'], 'stage');
  assert.equal(stage.getAttribute('role'), null);
  assert.equal(stage.getAttribute('aria-label'), null);
  mounted.unmount();
});

test('S07-01: pack-2 stage keeps role=menu aria-label "타이틀 메뉴"', () => {
  const doc = fakeDocument();
  const container = fakeContainer();
  const ctrl = controller(2);
  const mounted = mountNativeTitleMenu(doc, container, ctrl);
  const stage = mounted.element;
  assert.equal(stage.getAttribute('role'), 'menu');
  assert.equal(stage.getAttribute('aria-label'), '타이틀 메뉴');
  mounted.unmount();
});
