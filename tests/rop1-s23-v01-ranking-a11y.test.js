/** S23-V01: ranking overlay accessible names equal the drawn bank text (pack 1).
 *
 * NetMenu_Render 0x587e8 fetches only bank strings on the reachable pages:
 * page 0 t/_T_N[9]/[10]/[0] + t/RTCM[13] '확인' (getLinkedText calls
 * 0x588bc/0x588cc/0x58954/0x58994), pages 1/2 t/_T_N[1]/[2] + t/RTCM[11]
 * '예'/[12] '아니오' (0x58aa4/0x58af4/0x58b44). No drawn string on these
 * pages says the server is unsupported or that no request was sent. The
 * port's accessible names must therefore be the drawn text only: the stage
 * is '순위 메뉴', controls are '확인'/'예'/'아니오'/'취소'. Rects, roles
 * and focus handling are unchanged; packs 2-6 keep the longer descriptions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNativeNetworkMenu,
  describeControls,
  mountNativeNetworkMenu,
  NETWORK_CANCEL_RECT,
  NETWORK_OPTION_RECTS,
  NETWORK_RETURN_SELECTION,
} from '../src/ui/native-network-menu.js';

function stubDoc() {
  const makeEl = (tag) => {
    const listeners = {};
    return {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); child.parentNode = this; return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        listeners[type] = type === 'click'
          ? (ev) => fn({ preventDefault() {}, stopPropagation() {}, ...(ev ?? {}) })
          : fn;
      },
      removeEventListener(type) { delete listeners[type]; },
      click() { listeners.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i < 0) throw new Error('no child');
        this.children.splice(i, 1);
      },
    };
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl, activeElement: null },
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

function stateAt(netState, packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  if (netState === 1) controller.pressKey('ok');
  if (netState === 2) {
    controller.pressKey('ok'); // 0 -> 1
    controller.pressKey('ok'); // 1 -> 3 (connecting) for pack 1
    controller.hideNotify(); // -> 2 (retry)
  }
  assert.equal(controller.state.netState, netState);
  return controller;
}

// S23-V01: pack-1 control descriptors name the drawn texts on pages 0, 1, 2.
test('S23-V01: pack-1 ranking controls are named with the drawn text only', () => {
  assert.deepEqual(describeControls(stateAt(0).state).map((c) => [c.id, c.label, c.role]), [
    ['network-ok', '확인', 'button'],
  ]);
  assert.deepEqual(describeControls(stateAt(1).state).map((c) => [c.id, c.label, c.role]), [
    ['network-opt-0', '예', 'button'],
    ['network-opt-1', '아니오', 'button'],
    ['cancel', '취소', 'button'],
  ]);
  assert.deepEqual(describeControls(stateAt(2).state).map((c) => [c.id, c.label, c.role]), [
    ['network-opt-0', '예', 'button'],
    ['network-opt-1', '아니오', 'button'],
    ['cancel', '취소', 'button'],
  ]);
});

// S23-V01: rects, roles and the return selection are unchanged.
test('S23-V01: pack-1 ranking geometry and return selection are unchanged', () => {
  assert.deepEqual(describeControls(stateAt(0).state)[0].rect, [0, 0, 240, 400]);
  const controls = describeControls(stateAt(1).state);
  assert.deepEqual(controls[0].rect, [...NETWORK_OPTION_RECTS[0]]);
  assert.deepEqual(controls[1].rect, [...NETWORK_OPTION_RECTS[1]]);
  assert.deepEqual(controls[2].rect, [...NETWORK_CANCEL_RECT]);
  assert.equal(NETWORK_RETURN_SELECTION, 3);
});

// S23-V01: the mounted pack-1 stage is '순위 메뉴' and buttons carry the drawn
// text; the port-only adapter sentence never appears. Driving the real mount
// path (mountNativeNetworkMenu + refresh) is the production path here.
test('S23-V01: pack-1 mounted stage and buttons expose drawn-text names only', () => {
  const { doc, root, buttons } = stubDoc();
  const controller = stateAt(0);
  const mounted = mountNativeNetworkMenu(doc, root, controller, {});
  assert.equal(mounted.element.attrs['aria-label'], '순위 메뉴');
  assert.equal(String(mounted.element.attrs['aria-label']).includes('지원하지'), false);
  let els = buttons();
  assert.deepEqual(els.map((b) => b.attrs['aria-label']), ['확인']);
  assert.ok(els.every((b) => String(b.textContent) === b.attrs['aria-label']));
  controller.pressKey('ok');
  mounted.refresh();
  assert.equal(mounted.element.attrs['aria-label'], '순위 메뉴');
  els = buttons();
  assert.deepEqual(els.map((b) => b.attrs['aria-label']), ['예', '아니오', '취소']);
  assert.ok(!els.some((b) => String(b.attrs['aria-label']).includes('순위 접속')));
  assert.ok(!els.some((b) => String(b.attrs['aria-label']).includes('메인 선택')));
  mounted.unmount();
});

// S23-V01: packs 2-6 keep the longer adapter descriptions (out of scope).
test('S23-V01: packs 2-6 keep their longer ranking descriptions', () => {
  const controls = describeControls(stateAt(1, 2).state);
  assert.equal(controls[0].id, 'network-opt-0');
  assert.notEqual(controls[0].label, '예');
});
