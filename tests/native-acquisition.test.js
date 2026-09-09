/** Unit tests for the original type0/1/2 acquisition popup seam. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACQUIRE_ARROW,
  ACQUIRE_COMMON,
  ACQUIRE_FILL_ALPHA,
  ACQUIRE_FRAME,
  ACQUIRE_ICON,
  ACQUIRE_NAME,
  ACQUIRE_OK_RECT,
  ACQUIRE_SUB_ICON,
  acquireOkAt,
  describeAcquisitionDraw,
  mountNativeAcquisitionLayer,
} from '../src/ui/native-acquisition.js';
import {
  acquisitionFramePhase,
  paintAcquisition,
  validateAcquisitionAssets,
} from '../src/render/native-acquisition.js';

describe('acquisition frame geometry', () => {
  it('frame is 117x51 at 61,131 with inclusive border 61..177/131..181', () => {
    assert.deepEqual({ ...ACQUIRE_FRAME }, { x: 61, y: 131, w: 117, h: 51 });
    assert.equal(ACQUIRE_FRAME.x + ACQUIRE_FRAME.w - 1, 177);
    assert.equal(ACQUIRE_FRAME.y + ACQUIRE_FRAME.h - 1, 181);
  });
  it('icon/name/common/arrow anchors match the seam', () => {
    assert.deepEqual({ ...ACQUIRE_ICON }, { x: 79, y: 148, anchor: 0x12 });
    assert.deepEqual({ ...ACQUIRE_SUB_ICON }, { x: 73, y: 143, anchor: 9 });
    assert.deepEqual({ ...ACQUIRE_NAME }, { x: 92, y: 143, color: [232, 173, 74] });
    assert.deepEqual({ ...ACQUIRE_COMMON }, { x: 91, y: 161, color: [255, 255, 255] });
    assert.deepEqual({ ...ACQUIRE_ARROW }, { x: 166, y: 174, anchor: 9, child: 4 });
    assert.equal(ACQUIRE_FILL_ALPHA, 140 / 255);
  });
  it('OK touch is exactly the frame; outside points never ack', () => {
    assert.deepEqual([...ACQUIRE_OK_RECT], [61, 131, 117, 51]);
    assert.equal(acquireOkAt(61, 131), true);
    assert.equal(acquireOkAt(177, 181), true);
    assert.equal(acquireOkAt(60, 131), false);
    assert.equal(acquireOkAt(178, 131), false);
    assert.equal(acquireOkAt(61, 182), false);
    assert.equal(acquireOkAt(NaN, 131), false);
  });
});

describe('acquisition draw plan', () => {
  it('type0 plans carry icon/name/common with no description field', () => {
    const ops = describeAcquisitionDraw({ type: 0, itemId: 7, name: '핀', common: '아이템 입수' });
    assert.equal(ops.kind, 'native-acquisition');
    assert.equal(ops.itemId, 7);
    assert.equal(ops.name, '핀');
    assert.equal(ops.common, '아이템 입수');
    assert.deepEqual({ ...ops.icon }, { x: 79, y: 148, anchor: 0x12 });
    assert.equal(ops.iconSource, 'rmi');
    assert.equal(ops.iconChild, 7);
    assert.ok(!('dsc' in ops) && !('text' in ops) && !('description' in ops));
  });
  it('type1/2 plans share the frame with the (73,143) anchor-9 icon and exact subject/common', () => {
    const char = describeAcquisitionDraw({ type: 1, characterRow: 3, name: '홍길동', common: '캐릭터 갱신' });
    assert.equal(char.kind, 'native-acquisition');
    assert.equal(char.type, 1);
    assert.equal(char.characterRow, 3);
    assert.equal(char.name, '홍길동');
    assert.equal(char.common, '캐릭터 갱신');
    assert.deepEqual({ ...char.icon }, { x: 73, y: 143, anchor: 9 });
    assert.equal(char.iconSource, 'gameUi');
    assert.equal(char.iconChild, 0);
    assert.deepEqual({ ...char.frame }, { x: 61, y: 131, w: 117, h: 51 });
    assert.deepEqual({ ...char.arrow }, { x: 166, y: 174, anchor: 9, child: 4 });
    assert.ok(!('dsc' in char) && !('text' in char) && !('description' in char));
    const keyword = describeAcquisitionDraw({ type: 2, keywordId: 5, name: '열쇠', common: '키워드 입수' });
    assert.equal(keyword.type, 2);
    assert.equal(keyword.keywordId, 5);
    assert.deepEqual({ ...keyword.icon }, { x: 73, y: 143, anchor: 9 });
    assert.equal(keyword.iconSource, 'rmkw');
    assert.equal(keyword.iconChild, 0);
    assert.ok(!('dsc' in keyword) && !('text' in keyword) && !('description' in keyword));
  });
  it('unknown types and bad ids yield no plan', () => {
    assert.equal(describeAcquisitionDraw({ type: 3, itemId: 3 }), null);
    assert.equal(describeAcquisitionDraw({ type: 0, itemId: -1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 0 }), null);
    assert.equal(describeAcquisitionDraw({ type: 1, characterRow: -1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 1, itemId: 3 }), null);
    assert.equal(describeAcquisitionDraw({ type: 2, keywordId: -1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 2 }), null);
    assert.equal(describeAcquisitionDraw({ type: 2, itemId: 3 }), null);
  });
  it('frame phase is y-1 exactly when MainFrame%6==1', () => {
    assert.equal(acquisitionFramePhase(1), true);
    assert.equal(acquisitionFramePhase(7), true);
    assert.equal(acquisitionFramePhase(0), false);
    assert.equal(acquisitionFramePhase(6), false);
  });
});

describe('acquisition paint', () => {
  function fakeRenderer() {
    const calls = [];
    return {
      calls,
      font: {},
      ctx: {
        canvas: { width: 240, height: 400 },
        save() { calls.push(['save']); },
        restore() { calls.push(['restore']); },
        getImageData(x, y, width, height) {
          calls.push(['getImageData', x, y, width, height]);
          return { width, height, data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
        strokeRect(...a) { calls.push(['strokeRect', ...a]); },
        set globalAlpha(v) { calls.push(['alpha', v]); },
        set fillStyle(v) { calls.push(['fill', v]); },
        set strokeStyle(v) { calls.push(['stroke', v]); },
        set lineWidth(v) { calls.push(['lineWidth', v]); },
      },
      drawAnchored(img, x, y, anchor) { calls.push(['image', img, x, y, anchor]); },
      drawRunText(text, x, y, color, align) { calls.push(['text', text, x, y, color, align]); },
    };
  }
  const plan = () => describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
  it('paints fill/border/icon/name/common/arrow from original art only', () => {
    const renderer = fakeRenderer();
    paintAcquisition(renderer, plan(), { rmi: { 2: 'icon2' }, rmgc: [0, 1, 2, 3, 'arrow4'] }, false);
    const kinds = renderer.calls.map((c) => c[0]);
    assert.deepEqual(kinds.slice(0, 3), ['save', 'getImageData', 'putImageData']);
    assert.deepEqual(renderer.calls[1], ['getImageData', 61, 131, 117, 51]);
    assert.deepEqual(renderer.calls[2], ['putImageData', 61, 131, 117, 51]);
    assert.ok(kinds.includes('image') && kinds.includes('text'));
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'icon2').slice(2),
      [79, 148, 0x12],
    );
    assert.deepEqual(
      renderer.calls.filter((c) => c[0] === 'text').map((c) => [c[1], c[2], c[3], c[4], c[5]]),
      [
        ['핀', 92, 143, 'rgb(232,173,74)', 'left'],
        ['아이템 입수', 91, 161, 'rgb(255,255,255)', 'left'],
      ],
    );
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'arrow4').slice(2),
      [166, 174, 9],
    );
  });
  it('frame phase drops the arrow one pixel', () => {
    const renderer = fakeRenderer();
    paintAcquisition(renderer, plan(), { rmi: { 2: 'icon2' }, rmgc: [0, 1, 2, 3, 'arrow4'] }, true);
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'arrow4').slice(2),
      [166, 173, 9],
    );
  });
  it('missing art throws instead of guessing', () => {
    const renderer = fakeRenderer();
    assert.throws(() => validateAcquisitionAssets(plan(), { rmi: {}, rmgc: [0, 1, 2, 3, 4] }), /p\/RMI/);
    assert.throws(() => validateAcquisitionAssets(plan(), { rmi: { 2: 'i' }, rmgc: [] }), /p\/RMGC/);
    assert.throws(() => paintAcquisition(renderer, plan(), { rmi: {}, rmgc: [0, 1, 2, 3, 4] }), /p\/RMI/);
  });
  it('type1 paints the p/_IMG_G_UI child-0 icon at (73,143) anchor 9', () => {
    const renderer = fakeRenderer();
    const ops = describeAcquisitionDraw({ type: 1, characterRow: 3, name: '홍길동', common: '캐릭터 갱신' });
    paintAcquisition(renderer, ops, { gameUi: ['person0'], rmgc: [0, 1, 2, 3, 'arrow4'] }, false);
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'person0').slice(2),
      [73, 143, 9],
    );
    assert.deepEqual(
      renderer.calls.filter((c) => c[0] === 'text').map((c) => [c[1], c[2], c[3], c[4], c[5]]),
      [
        ['홍길동', 92, 143, 'rgb(232,173,74)', 'left'],
        ['캐릭터 갱신', 91, 161, 'rgb(255,255,255)', 'left'],
      ],
    );
    assert.throws(() => validateAcquisitionAssets(ops, { gameUi: [], rmgc: [0, 1, 2, 3, 4] }), /p\/_IMG_G_UI/);
    assert.throws(() => validateAcquisitionAssets(ops, { gameUi: ['p'], rmgc: [] }), /p\/RMGC/);
  });
  it('type2 paints the p/RMKW child-0 icon at (73,143) anchor 9', () => {
    const renderer = fakeRenderer();
    const ops = describeAcquisitionDraw({ type: 2, keywordId: 5, name: '열쇠', common: '키워드 입수' });
    paintAcquisition(renderer, ops, { rmkw: ['kw0'], rmgc: [0, 1, 2, 3, 'arrow4'] }, true);
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'kw0').slice(2),
      [73, 143, 9],
    );
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'arrow4').slice(2),
      [166, 173, 9],
    );
    assert.throws(() => validateAcquisitionAssets(ops, { rmkw: [], rmgc: [0, 1, 2, 3, 4] }), /p\/RMKW/);
  });
  it('unknown popup types are rejected, never painted', () => {
    const renderer = fakeRenderer();
    assert.throws(() => validateAcquisitionAssets({ kind: 'native-acquisition', type: 9 }, { rmgc: [0, 1, 2, 3, 4] }), /unknown popup type/);
    assert.throws(() => paintAcquisition(renderer, { kind: 'native-acquisition', type: 9 }, { rmgc: [0, 1, 2, 3, 4] }), /unknown popup type/);
  });
});

describe('acquisition layer control', () => {
  function fakeDoc() {
    const buttons = [];
    return {
      buttons,
      createElement(tag) {
        const listeners = {};
        const el = {
          tag,
          attrs: {},
          style: {},
          children: [],
          setAttribute(k, v) { el.attrs[k] = v; },
          getAttribute(k) { return el.attrs[k] ?? null; },
          addEventListener(name, fn) { listeners[name] = fn; },
          append(child) { el.children.push(child); },
          click() { listeners.click?.(); },
        };
        if (tag === 'button') buttons.push(el);
        return el;
      },
    };
  }
  it('mounts exactly one transparent OK control with the subject name', () => {
    const doc = fakeDoc();
    const container = { children: [], append(c) { container.children.push(c); }, replaceChildren() { container.children = []; } };
    const model = describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
    let acked = 0;
    const handle = mountNativeAcquisitionLayer(doc, container, model, { onAck: () => { acked += 1; } });
    assert.equal(doc.buttons.length, 1);
    const btn = doc.buttons[0];
    assert.equal(btn.attrs['data-menu-action'], 'acquire-ok');
    assert.match(btn.attrs['aria-label'], /핀/);
    assert.equal(btn.attrs['aria-label'], '핀 아이템 입수 확인');
    assert.equal(btn.style.left, `${(61 / 240) * 100}%`);
    assert.equal(btn.style.top, `${(131 / 400) * 100}%`);
    assert.equal(btn.style.width, `${(117 / 240) * 100}%`);
    assert.equal(btn.style.height, `${(51 / 400) * 100}%`);
    btn.click();
    assert.equal(acked, 1);
    handle.unmount();
    assert.equal(acked, 1);
    btn.click();
    assert.equal(acked, 1);
  });
  it('mounts exactly one OK control for type1/2 with no duplicated ack surface', () => {
    const doc = fakeDoc();
    const container = { children: [], append(c) { container.children.push(c); }, replaceChildren() { container.children = []; } };
    const model = describeAcquisitionDraw({ type: 2, keywordId: 5, name: '열쇠', common: '키워드 입수' });
    let acked = 0;
    const handle = mountNativeAcquisitionLayer(doc, container, model, { onAck: () => { acked += 1; } });
    assert.equal(doc.buttons.length, 1);
    assert.equal(doc.buttons[0].attrs['data-menu-action'], 'acquire-ok');
    assert.equal(doc.buttons[0].attrs['aria-label'], '열쇠 키워드 입수 확인');
    assert.equal(container.children.length, 1);
    doc.buttons[0].click();
    assert.equal(acked, 1);
    handle.unmount();
    doc.buttons[0].click();
    assert.equal(acked, 1);
  });
});
