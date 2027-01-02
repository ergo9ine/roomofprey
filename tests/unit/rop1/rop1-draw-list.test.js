// rop1 draw-list IR: frozen op constructors, recorder, executor, diff.
import assert from 'node:assert/strict';
import test, { describe, it } from 'node:test';
import {
  ROP1_DRAW_LIST_SCHEMA,
  createDrawRecorder,
  diffDrawLists,
  executeDrawList,
  opBlit,
  opBlitScreenClip,
  opClear,
  opClipPop,
  opClipPush,
  opDrawLine,
  opFillAlphaRect,
  opFillRect,
  opFillRect565,
  opGlyphs,
  opMaskShape,
  opStrokeRect,
  opTextLine,
  opTextPage,
} from '../../../src/packs/rop1/presentation/render/draw-list.js';

function createMockFb() {
  const calls = [];
  const record = (name) => (...args) => {
    calls.push({ name, args });
  };
  return {
    calls,
    clear: record('clear'),
    fillRect565: record('fillRect565'),
    fillRectRgb: record('fillRectRgb'),
    fillAlphaRect: record('fillAlphaRect'),
    strokeRect: record('strokeRect'),
    drawLine: record('drawLine'),
    blitImage: record('blitImage'),
    blitScreenClip: record('blitScreenClip'),
    maskShape: record('maskShape'),
    drawGlyph: record('drawGlyph'),
    drawTextLine: record('drawTextLine'),
    drawTextPage: record('drawTextPage'),
    saveClip: record('saveClip'),
    setClip: record('setClip'),
    restoreClip: record('restoreClip'),
  };
}

function callsNamed(fb, name) {
  return fb.calls.filter((call) => call.name === name);
}

describe('op constructors', () => {
  it('schema constant is the v1 tag', () => {
    assert.equal(ROP1_DRAW_LIST_SCHEMA, 'rop1-draw-list/1');
  });

  it('opClear defaults to 0 and masks the word to 16 bits', () => {
    assert.deepEqual({ ...opClear() }, { op: 'clear', word: 0 });
    assert.deepEqual({ ...opClear(0x1ffff) }, { op: 'clear', word: 0xffff });
    assert.ok(Object.isFrozen(opClear(1)));
  });

  it('opFillRect565 masks the word and freezes', () => {
    const op = opFillRect565(1, 2, 3, 4, 0x12345);
    assert.deepEqual({ ...op }, { op: 'fillRect565', x: 1, y: 2, w: 3, h: 4, word: 0x2345 });
    assert.ok(Object.isFrozen(op));
  });

  it('opFillRect freezes an array color copy and passes strings through', () => {
    const color = [255, 128, 0];
    const op = opFillRect(1, 2, 3, 4, color);
    assert.deepEqual({ ...op }, { op: 'fillRect', x: 1, y: 2, w: 3, h: 4, color: [255, 128, 0] });
    assert.ok(Object.isFrozen(op));
    assert.ok(Object.isFrozen(op.color));
    assert.notEqual(op.color, color);
    color[0] = 1;
    assert.equal(op.color[0], 255);
    assert.equal(opFillRect(0, 0, 1, 1, '#ff0000').color, '#ff0000');
  });

  it('opFillAlphaRect defaults to frozen black and copies the rgb triple', () => {
    const fallback = opFillAlphaRect(1, 2, 3, 4, 128);
    assert.deepEqual({ ...fallback }, { op: 'fillAlphaRect', x: 1, y: 2, w: 3, h: 4, alpha: 128, color: [0, 0, 0] });
    assert.ok(Object.isFrozen(fallback.color));
    const color = [10, 20, 30];
    const op = opFillAlphaRect(0, 0, 5, 6, 64, color);
    assert.deepEqual([...op.color], [10, 20, 30]);
    assert.ok(Object.isFrozen(op));
    assert.ok(Object.isFrozen(op.color));
    assert.notEqual(op.color, color);
  });

  it('opStrokeRect and opDrawLine carry their fields frozen', () => {
    const stroke = opStrokeRect(1, 2, 3, 4, '#ffffff');
    assert.deepEqual({ ...stroke }, { op: 'strokeRect', x: 1, y: 2, w: 3, h: 4, color: '#ffffff' });
    const line = opDrawLine(0, 1, 2, 3, [1, 2, 3]);
    assert.deepEqual({ ...line }, { op: 'drawLine', x0: 0, y0: 1, x1: 2, y1: 3, color: [1, 2, 3] });
    assert.ok(Object.isFrozen(stroke));
    assert.ok(Object.isFrozen(line));
  });

  it('opBlit fills defaults and honors every option', () => {
    const image = { id: 'img' };
    const bare = opBlit(image, 5, 6);
    assert.deepEqual({ ...bare }, {
      op: 'blit', image, x: 5, y: 6, sx: 0, sy: 0, sw: null, sh: null, dw: null, dh: null,
      flipH: false, flipV: false, alpha: 255, nativeAlpha: false,
    });
    assert.ok(Object.isFrozen(bare));
    const full = opBlit(image, 5, 6, {
      sx: 1, sy: 2, sw: 3, sh: 4, dw: 5, dh: 6, flipH: true, flipV: true, alpha: 128, nativeAlpha: true,
    });
    assert.deepEqual({ ...full }, {
      op: 'blit', image, x: 5, y: 6, sx: 1, sy: 2, sw: 3, sh: 4, dw: 5, dh: 6,
      flipH: true, flipV: true, alpha: 128, nativeAlpha: true,
    });
    // Non-true truthy flags normalize to false.
    assert.equal(opBlit(image, 0, 0, { flipH: 1, nativeAlpha: 'yes' }).flipH, false);
    assert.equal(opBlit(image, 0, 0, { flipH: 1, nativeAlpha: 'yes' }).nativeAlpha, false);
  });

  it('opBlitScreenClip freezes a crop copy', () => {
    const image = { id: 'img' };
    const crop = { x: 1, y: 2, w: 3, h: 4 };
    const op = opBlitScreenClip(image, 5, 6, crop);
    assert.deepEqual({ ...op }, { op: 'blitScreenClip', image, x: 5, y: 6, crop: { x: 1, y: 2, w: 3, h: 4 } });
    assert.ok(Object.isFrozen(op));
    assert.ok(Object.isFrozen(op.crop));
    assert.notEqual(op.crop, crop);
    crop.w = 99;
    assert.equal(op.crop.w, 3);
  });

  it('opMaskShape handles clip copies and both closedDisc spellings', () => {
    const bare = opMaskShape(10, 20, 30);
    assert.deepEqual({ ...bare }, { op: 'maskShape', cx: 10, cy: 20, radius: 30, clip: null, closedDisc: false });
    const clip = { x: 0, y: 1, w: 240, h: 400 };
    const withClip = opMaskShape(10, 20, 30, clip, { closedDisc: true });
    assert.deepEqual({ ...withClip.clip }, { x: 0, y: 1, w: 240, h: 400 });
    assert.ok(Object.isFrozen(withClip.clip));
    assert.notEqual(withClip.clip, clip);
    assert.equal(withClip.closedDisc, true);
    assert.equal(opMaskShape(0, 0, 5, null, true).closedDisc, true);
    assert.equal(opMaskShape(0, 0, 5, null, {}).closedDisc, false);
    assert.ok(Object.isFrozen(withClip));
  });

  it('opGlyphs freezes the items array and each item, with default color', () => {
    const items = [{ char: 'a', dx: 1 }, { ch: 'b', dy: 2, color: '#f00' }];
    const op = opGlyphs(items, 10, 20);
    assert.equal(op.op, 'glyphs');
    assert.equal(op.x, 10);
    assert.equal(op.y, 20);
    assert.equal(op.color, '#ffffff');
    assert.ok(Object.isFrozen(op));
    assert.ok(Object.isFrozen(op.items));
    assert.ok(op.items.every((item) => Object.isFrozen(item)));
    assert.notEqual(op.items, items);
    assert.notEqual(op.items[0], items[0]);
    items[0].dx = 99;
    items.push({ char: 'z' });
    assert.equal(op.items.length, 2);
    assert.equal(op.items[0].dx, 1);
    assert.equal(opGlyphs([], 0, 0, { color: '#123456' }).color, '#123456');
  });

  it('opTextLine stringifies text and fills defaults', () => {
    const op = opTextLine(12345, 5, 6);
    assert.deepEqual({ ...op }, {
      op: 'textLine', text: '12345', x: 5, y: 6, color: '#ffffff', align: 'left', boxWidth: null,
    });
    assert.ok(Object.isFrozen(op));
    const custom = opTextLine('hi', 5, 6, { color: '#000000', align: 'right', boxWidth: 77 });
    assert.deepEqual({ ...custom }, {
      op: 'textLine', text: 'hi', x: 5, y: 6, color: '#000000', align: 'right', boxWidth: 77,
    });
  });

  it('opTextPage fills defaults and keeps page/icons references', () => {
    const page = { lines: [] };
    const icons = [{ id: 'i0' }];
    const bare = opTextPage(page, 3, 4);
    assert.deepEqual({ ...bare }, {
      op: 'textPage', page, x: 3, y: 4, defaultColor: '#ffffff', colorOverride: null, lineHeight: 15, icons: null,
    });
    assert.ok(Object.isFrozen(bare));
    const custom = opTextPage(page, 3, 4, {
      defaultColor: '#111111', colorOverride: '#222222', lineHeight: 21, icons,
    });
    assert.equal(custom.defaultColor, '#111111');
    assert.equal(custom.colorOverride, '#222222');
    assert.equal(custom.lineHeight, 21);
    assert.equal(custom.icons, icons);
  });

  it('opClipPush and opClipPop freeze', () => {
    const push = opClipPush(1, 2, 3, 4);
    assert.deepEqual({ ...push }, { op: 'clipPush', x: 1, y: 2, w: 3, h: 4 });
    const pop = opClipPop();
    assert.deepEqual({ ...pop }, { op: 'clipPop' });
    assert.ok(Object.isFrozen(push));
    assert.ok(Object.isFrozen(pop));
  });
});

describe('createDrawRecorder', () => {
  it('push appends, returns the op, and length tracks pushes', () => {
    const recorder = createDrawRecorder();
    assert.equal(recorder.length, 0);
    const clear = opClear(7);
    assert.equal(recorder.push(clear), clear);
    recorder.push(opClipPop());
    assert.equal(recorder.length, 2);
  });

  it('push rejects anything without a string op', () => {
    const recorder = createDrawRecorder();
    for (const bad of [null, undefined, {}, { op: 42 }, 'clear', 7]) {
      assert.throws(() => recorder.push(bad), /string op/);
    }
    assert.equal(recorder.length, 0);
  });

  it('snapshot is frozen with schema/owner/tag and an isolated ops copy', () => {
    const recorder = createDrawRecorder({ owner: 'title', tag: 'frame-9' });
    recorder.push(opClear(1));
    const snap = recorder.snapshot();
    assert.equal(snap.schema, ROP1_DRAW_LIST_SCHEMA);
    assert.equal(snap.owner, 'title');
    assert.equal(snap.tag, 'frame-9');
    assert.deepEqual([...snap.ops], [opClear(1)]);
    assert.ok(Object.isFrozen(snap));
    assert.ok(Object.isFrozen(snap.ops));
    recorder.push(opClipPop());
    assert.equal(snap.ops.length, 1, 'later pushes do not leak into the snapshot');
    assert.equal(recorder.length, 2);
  });

  it('snapshot defaults owner/tag and clear empties the recorder', () => {
    const recorder = createDrawRecorder();
    recorder.push(opClipPop());
    recorder.clear();
    assert.equal(recorder.length, 0);
    const snap = recorder.snapshot();
    assert.equal(snap.owner, 'rop1');
    assert.equal(snap.tag, '');
    assert.deepEqual([...snap.ops], []);
  });
});

describe('executeDrawList', () => {
  it('validates fb and the list shape', () => {
    const fb = createMockFb();
    assert.throws(() => executeDrawList(null, []), /fb/);
    assert.throws(() => executeDrawList(undefined, []), /fb/);
    assert.throws(() => executeDrawList(42, []), /fb/);
    assert.throws(() => executeDrawList(fb, null), /ops array/);
    assert.throws(() => executeDrawList(fb, {}), /ops array/);
    assert.deepEqual(executeDrawList(fb, []), { executed: 0 });
  });

  it('dispatches every op type to the matching fb method in order', () => {
    const fb = createMockFb();
    const font = { name: 'fake-font' };
    const policy = { mode: 'patched' };
    const image = { id: 'img' };
    const page = { lines: [{ items: [] }] };
    const ops = [
      opClear(0x1234),
      opFillRect565(1, 2, 3, 4, 0x1ffff),
      opFillRect(5, 6, 7, 8, [255, 0, 0]),
      opFillAlphaRect(9, 10, 11, 12, 128, [0, 255, 0]),
      opStrokeRect(1, 1, 2, 2, '#ffffff'),
      opDrawLine(0, 0, 9, 9, '#000000'),
      opBlit(image, 10, 20, { sw: 5, sh: 6, dw: 7, dh: 8, flipH: true, alpha: 200, nativeAlpha: true }),
      opBlitScreenClip(image, 1, 2, { x: 3, y: 4, w: 5, h: 6 }),
      opMaskShape(100, 200, 30, { x: 0, y: 0, w: 240, h: 400 }, { closedDisc: true }),
      opGlyphs([
        { char: 'a', dx: 1, dy: 2 },
        { ch: 'b', x: 3, y: 4, color: '#ff0000' },
        { kind: 'icon', iconIndex: 0, dx: 9, dy: 9 },
      ], 10, 20, { color: '#abcdef' }),
      opTextLine('hello', 5, 6, { color: '#111111', align: 'center', boxWidth: 99 }),
      opTextPage(page, 7, 8, { defaultColor: '#222222', colorOverride: '#333333', lineHeight: 17 }),
      opClipPush(0, 0, 240, 400),
      opClipPop(),
    ];
    assert.deepEqual(executeDrawList(fb, ops, { font, policy }), { executed: 14 });
    assert.deepEqual(fb.calls.map((call) => call.name), [
      'clear', 'fillRect565', 'fillRectRgb', 'fillAlphaRect', 'strokeRect', 'drawLine',
      'blitImage', 'blitScreenClip', 'maskShape', 'drawGlyph', 'drawGlyph',
      'drawTextLine', 'drawTextPage', 'saveClip', 'setClip', 'restoreClip',
    ]);
    const byName = (name) => callsNamed(fb, name)[0].args;
    assert.deepEqual(byName('clear'), [0x1234]);
    assert.deepEqual(byName('fillRect565'), [1, 2, 3, 4, 0xffff]);
    assert.deepEqual(byName('fillRectRgb'), [5, 6, 7, 8, [255, 0, 0]]);
    assert.deepEqual(byName('fillAlphaRect'), [9, 10, 11, 12, 128, [0, 255, 0]]);
    assert.deepEqual(byName('strokeRect'), [1, 1, 2, 2, '#ffffff']);
    assert.deepEqual(byName('drawLine'), [0, 0, 9, 9, '#000000']);
    assert.deepEqual(byName('blitImage'), [image, 10, 20, {
      sx: 0, sy: 0, flipH: true, flipV: false, alpha: 200, nativeAlpha: true, sw: 5, sh: 6, dw: 7, dh: 8,
    }]);
    assert.deepEqual(byName('blitScreenClip'), [image, 1, 2, { x: 3, y: 4, w: 5, h: 6 }]);
    const maskArgs = byName('maskShape');
    assert.deepEqual(maskArgs.slice(0, 4), [100, 200, 30, { x: 0, y: 0, w: 240, h: 400 }]);
    assert.deepEqual(maskArgs[4], { closedDisc: true, policy });
    assert.equal(maskArgs[4].policy, policy);
    assert.deepEqual(callsNamed(fb, 'drawGlyph').map((call) => call.args), [
      [font, 'a', 11, 22, '#abcdef'],
      [font, 'b', 13, 24, '#ff0000'],
    ]);
    assert.deepEqual(byName('drawTextLine'), [font, 'hello', 5, 6, {
      color: '#111111', align: 'center', boxWidth: 99,
    }]);
    const pageArgs = byName('drawTextPage');
    assert.deepEqual(pageArgs.slice(0, 4), [font, page, 7, 8]);
    assert.equal(pageArgs[4].defaultColor, '#222222');
    assert.equal(pageArgs[4].colorOverride, '#333333');
    assert.equal(pageArgs[4].lineHeight, 17);
    assert.equal(pageArgs[4].drawIcon, undefined);
    assert.deepEqual(byName('setClip'), [0, 0, 240, 400]);
  });

  it('accepts a recorder snapshot envelope as well as a bare array', () => {
    const fb = createMockFb();
    const recorder = createDrawRecorder();
    recorder.push(opClear(3));
    recorder.push(opClipPop());
    assert.deepEqual(executeDrawList(fb, recorder.snapshot()), { executed: 2 });
    assert.deepEqual(fb.calls.map((call) => call.name), ['clear', 'restoreClip']);
  });

  it('omits null blit source/dest sizes from the fb options', () => {
    const fb = createMockFb();
    const image = { id: 'img' };
    executeDrawList(fb, [opBlit(image, 1, 2)]);
    const opts = callsNamed(fb, 'blitImage')[0].args[3];
    assert.equal(opts.sw, undefined);
    assert.equal(opts.sh, undefined);
    assert.equal(opts.dw, undefined);
    assert.equal(opts.dh, undefined);
    assert.equal('sw' in opts, false);
    assert.equal(opts.alpha, 255);
  });

  it('throws on unknown ops, naming the offending op', () => {
    const fb = createMockFb();
    assert.throws(() => executeDrawList(fb, [{ op: 'nope' }]), /draw-list: unknown op nope/);
    assert.throws(() => executeDrawList(fb, [null]), /draw-list: unknown op undefined/);
    assert.throws(() => executeDrawList(fb, [opClear(0), { op: 'warp' }]), /unknown op warp/);
  });

  it('throws when text ops run without a font', () => {
    const fb = createMockFb();
    assert.throws(() => executeDrawList(fb, [opTextLine('x', 0, 0)]), /textLine requires a font/);
    assert.throws(() => executeDrawList(fb, [opTextPage({ lines: [] }, 0, 0)]), /textPage requires a font/);
    assert.equal(fb.calls.length, 0);
  });

  it('textPage icons callback blits rounded positions for both call shapes', () => {
    const fb = createMockFb();
    const font = { name: 'fake-font' };
    const page = { lines: [] };
    const icons = [{ id: 'icon0' }, { id: 'icon1' }];
    fb.drawTextPage = (...args) => {
      fb.calls.push({ name: 'drawTextPage', args });
      const opts = args[4];
      opts.drawIcon(fb, 1, 10.4, 20.6);
      opts.drawIcon(0, 5.2, 6.8);
    };
    const result = executeDrawList(fb, [opTextPage(page, 3, 4, { icons, defaultColor: '#101010' })], { font });
    assert.deepEqual(result, { executed: 1 });
    assert.deepEqual(callsNamed(fb, 'blitImage').map((call) => call.args), [
      [icons[1], 10, 21],
      [icons[0], 5, 7],
    ]);
  });

  it('textLine center with boxWidth null resolves the native left via measureLine', () => {
    const fb = createMockFb();
    const measured = [];
    const font = {
      measureLine(text) {
        measured.push(text);
        return { width: 11 };
      },
    };
    executeDrawList(fb, [opTextLine('hello', 120, 42, { align: 'center', color: '#abcdef' })], { font });
    // nativeWidth = 11 + 1 = 12; left = 120 - (12 >> 1) = 114.
    assert.deepEqual(measured, ['hello']);
    assert.deepEqual(callsNamed(fb, 'drawTextLine')[0].args, [font, 'hello', 114, 42, {
      color: '#abcdef', align: 'left', boxWidth: null,
    }]);
  });

  it('textLine right with boxWidth null resolves the native left via measureLine', () => {
    const fb = createMockFb();
    const font = { measureLine: () => ({ width: 11 }) };
    executeDrawList(fb, [opTextLine('hello', 120, 42, { align: 'right', color: '#abcdef' })], { font });
    // nativeWidth = 11 + 1 = 12; left = 120 - 12 = 108.
    assert.deepEqual(callsNamed(fb, 'drawTextLine')[0].args, [font, 'hello', 108, 42, {
      color: '#abcdef', align: 'left', boxWidth: null,
    }]);
  });

  it('textLine empty text keeps x as the left edge (nativeWidth 0)', () => {
    const fb = createMockFb();
    const font = { measureLine: () => ({ width: 0 }) };
    executeDrawList(fb, [opTextLine('', 120, 9, { align: 'center' })], { font });
    assert.deepEqual(callsNamed(fb, 'drawTextLine')[0].args, [font, '', 120, 9, {
      color: '#ffffff', align: 'left', boxWidth: null,
    }]);
  });

  it('textLine center with an explicit boxWidth is forwarded unchanged', () => {
    const fb = createMockFb();
    const font = {
      measureLine() {
        throw new Error('measureLine must not run when boxWidth is given');
      },
    };
    executeDrawList(fb, [opTextLine('hello', 120, 42, { align: 'center', boxWidth: 80 })], { font });
    assert.deepEqual(callsNamed(fb, 'drawTextLine')[0].args, [font, 'hello', 120, 42, {
      color: '#ffffff', align: 'center', boxWidth: 80,
    }]);
  });

  it('textLine center with boxWidth null passes through when the font cannot measure', () => {
    const fb = createMockFb();
    const font = { name: 'measureless-font' };
    executeDrawList(fb, [opTextLine('hello', 120, 42, { align: 'center' })], { font });
    assert.deepEqual(callsNamed(fb, 'drawTextLine')[0].args, [font, 'hello', 120, 42, {
      color: '#ffffff', align: 'center', boxWidth: null,
    }]);
  });
});

describe('diffDrawLists', () => {
  it('identical lists are equal with no diffs', () => {
    const image = { id: 'img' };
    const expected = [opClear(1), opBlit(image, 2, 3), opFillRect(0, 0, 4, 4, [1, 2, 3])];
    const actual = [opClear(1), opBlit(image, 2, 3), opFillRect(0, 0, 4, 4, [1, 2, 3])];
    const result = diffDrawLists(expected, actual);
    assert.equal(result.equal, true);
    assert.equal(result.expectedCount, 3);
    assert.equal(result.actualCount, 3);
    assert.equal(result.firstDiff, null);
    assert.deepEqual(result.diffs, []);
    assert.equal(diffDrawLists([], []).equal, true);
    assert.equal(diffDrawLists([], []).firstDiff, null);
  });

  it('accepts envelopes on either side', () => {
    const recorder = createDrawRecorder();
    recorder.push(opClear(9));
    assert.equal(diffDrawLists(recorder.snapshot(), [opClear(9)]).equal, true);
    assert.equal(diffDrawLists([opClear(9)], recorder.snapshot()).equal, true);
  });

  it('reports a length mismatch at the first missing index', () => {
    const result = diffDrawLists([opClear(1)], [opClear(1), opClear(2)]);
    assert.equal(result.equal, false);
    assert.equal(result.expectedCount, 1);
    assert.equal(result.actualCount, 2);
    assert.deepEqual(result.firstDiff, {
      index: 1, kind: 'length', field: 'length', expected: 1, actual: 2,
    });
  });

  it('reports an op mismatch before any field detail', () => {
    const result = diffDrawLists([opClear(0)], [opClipPop()]);
    assert.equal(result.equal, false);
    assert.deepEqual(result.firstDiff, {
      index: 0, kind: 'op', field: 'op', expected: 'clear', actual: 'clipPop',
    });
  });

  it('reports a field mismatch with expected and actual values', () => {
    const result = diffDrawLists(
      [opClear(0), opFillRect(1, 2, 3, 4, '#ffffff')],
      [opClear(0), opFillRect(9, 2, 3, 4, '#ffffff')],
    );
    assert.equal(result.equal, false);
    assert.deepEqual(result.firstDiff, {
      index: 1, kind: 'field', field: 'x', expected: 1, actual: 9,
    });
    const colorResult = diffDrawLists(
      [opFillRect(0, 0, 1, 1, [1, 2, 3])],
      [opFillRect(0, 0, 1, 1, [1, 2, 4])],
    );
    assert.equal(colorResult.firstDiff.field, 'color');
    assert.deepEqual(colorResult.firstDiff.actual, [1, 2, 4]);
  });

  it('compares images by string id, falling back to reference equality', () => {
    const sameId = diffDrawLists(
      [opBlit({ id: 'hero', width: 1 }, 0, 0)],
      [opBlit({ id: 'hero', width: 999 }, 0, 0)],
    );
    assert.equal(sameId.equal, true);

    const diffId = diffDrawLists([opBlit({ id: 'hero' }, 0, 0)], [opBlit({ id: 'villain' }, 0, 0)]);
    assert.equal(diffId.equal, false);
    assert.equal(diffId.firstDiff.field, 'image');
    assert.deepEqual(diffId.firstDiff.expected, { id: 'hero' });
    assert.deepEqual(diffId.firstDiff.actual, { id: 'villain' });

    const shared = { width: 4 };
    assert.equal(diffDrawLists([opBlit(shared, 0, 0)], [opBlit(shared, 0, 0)]).equal, true);
    const distinct = diffDrawLists([opBlit({ width: 4 }, 0, 0)], [opBlit({ width: 4 }, 0, 0)]);
    assert.equal(distinct.equal, false);
    assert.equal(distinct.firstDiff.field, 'image');
  });

  it('does not crash on typed-array images', () => {
    const shared = new Uint8Array([1, 2, 3]);
    assert.equal(diffDrawLists([opBlit(shared, 0, 0)], [opBlit(shared, 0, 0)]).equal, true);
    const result = diffDrawLists(
      [opBlit(new Uint8Array([1, 2, 3]), 0, 0)],
      [opBlit(new Uint8Array([1, 2, 3]), 0, 0)],
    );
    assert.equal(result.equal, false);
    assert.equal(result.firstDiff.field, 'image');
  });

  it('reports nested crop and clip mismatches at their field', () => {
    const image = { id: 'img' };
    const cropResult = diffDrawLists(
      [opBlitScreenClip(image, 0, 0, { x: 0, y: 0, w: 10, h: 10 })],
      [opBlitScreenClip(image, 0, 0, { x: 0, y: 0, w: 11, h: 10 })],
    );
    assert.equal(cropResult.equal, false);
    assert.equal(cropResult.firstDiff.field, 'crop');
    assert.equal(cropResult.firstDiff.expected.w, 10);
    assert.equal(cropResult.firstDiff.actual.w, 11);

    const clipResult = diffDrawLists(
      [opMaskShape(5, 5, 9, { x: 0, y: 0, w: 10, h: 10 })],
      [opMaskShape(5, 5, 9, { x: 0, y: 1, w: 10, h: 10 })],
    );
    assert.equal(clipResult.equal, false);
    assert.equal(clipResult.firstDiff.field, 'clip');
  });

  it('caps recorded diffs at 50 while keeping equal and firstDiff accurate', () => {
    const expected = Array.from({ length: 60 }, (_, i) => opFillRect(i, 0, 1, 1, '#000000'));
    const actual = Array.from({ length: 60 }, (_, i) => opFillRect(1000 + i, 0, 1, 1, '#000000'));
    const result = diffDrawLists(expected, actual);
    assert.equal(result.equal, false);
    assert.equal(result.expectedCount, 60);
    assert.equal(result.actualCount, 60);
    assert.equal(result.diffs.length, 50);
    assert.deepEqual(result.firstDiff, {
      index: 0, kind: 'field', field: 'x', expected: 0, actual: 1000,
    });
  });
});
