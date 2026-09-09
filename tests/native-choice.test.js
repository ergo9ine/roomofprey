/** Isolated native blocking choice menu: geometry, input, phases, paint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CHOICE_PHASE_ACTIVE,
  choiceMenuWidth,
  computeChoiceLayout,
  createNativeChoice,
  hfChoiceLineCount,
  mountNativeChoiceLayer,
  wrapChoiceLabel,
} from '../src/ui/native-choice.js';
import {
  alphaForPhase,
  buildNativeChoicePlan,
  emphasizedForPhase,
  paintNativeChoice,
  validateNativeChoiceAssets,
} from '../src/render/native-choice.js';
import {
  ASCII_ADVANCE,
  ASCII_EXTENT,
  KOREAN_ADVANCE,
  KOREAN_EXTENT,
  createBitmapFont,
} from '../src/render/font.js';

// Independently stated source constants (task §1): W240/H400, two
// single-line rows => x32, y149 and y176, row width 176, height 20.
const W = 240;
const H = 400;

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-choice-action="([^"]+)"\]\[data-index="([^"]+)"\]$/.exec(sel);
        if (!m) return null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-choice-action'] === m[1]
          && c.attrs['data-index'] === m[2]) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-choice-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-choice-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
  };
  return doc;
}

function spyCtx() {
  const calls = [];
  return {
    calls,
    ctx: {
      canvas: { width: W, height: H },
      save() { calls.push(['save']); },
      restore() { calls.push(['restore']); },
      fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
      getImageData(x, y, width, height) {
        calls.push(['getImageData', x, y, width, height]);
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
      },
      putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
      drawImage() { calls.push(['drawImage']); },
      set globalAlpha(v) { calls.push(['globalAlpha', v]); },
      get globalAlpha() { return 1; },
      set fillStyle(v) { calls.push(['fillStyle', v]); },
      get fillStyle() { return ''; },
      // Meaningful non-visible drawable probe: only explicitly genuine
      // test-double sources (standing in for real CanvasImageSource)
      // yield a pattern. Property-only or forged shapes throw TypeError
      // exactly like the native brand check; the painter must convert
      // that into a clear unavailable-art error with no visible writes.
      createPattern(image, repetition) {
        calls.push(['createPattern', repetition]);
        if (image && image.__genuineCanvasSource === true) return { __pattern: true };
        throw new TypeError("Failed to execute 'createPattern' on 'CanvasRenderingContext2D': The provided value is not of type '(CanvasImageSource)'");
      },
    },
  };
}

/** Pixel-affecting calls only; the createPattern probe is non-visible. */
function visibleWrites(calls) {
  return calls.filter((c) => c[0] === 'fillRect' || c[0] === 'drawImage' || c[0] === 'strokeRect' || c[0] === 'putImageData');
}

function stubFont() {
  return {
    drawLine(ctx, text, x, y) {
      ctx.fillRect(x, y, String(text).length, 1);
      return { width: 0, drawn: 0 };
    },
  };
}

function stubRenderer(spy, font = stubFont()) {
  return {
    ctx: spy.ctx,
    font,
    drawAnchored() { spy.calls.push(['cursor']); },
  };
}

// Explicitly valid ready-cursor test double: a drawable original source
// with positive dimensions (canvas/ImageBitmap shape). The genuine marker
// stands in for the browser CanvasImageSource brand for the drawable
// probe. Bare `{}` or plain `{width,height}` objects are NOT valid
// doubles and must fail the probe. Plain `{w,h}` shapes fail even earlier.
function readyCursorArt(w = 9, h = 9) {
  return { width: w, height: h, __genuineCanvasSource: true };
}

function readyAssets(font = stubFont()) {
  return { rmgm: [{ width: 17, height: 16 }, readyCursorArt()], font };
}

// ---- bitmap layout behavior ties to the real helpers ----

test('wrap metrics match the recovered bitmap font constants', () => {
  assert.equal(ASCII_ADVANCE, 7);
  assert.equal(ASCII_EXTENT, 6);
  assert.equal(KOREAN_ADVANCE, 11);
  assert.equal(KOREAN_EXTENT, 10);
  // 23 ASCII glyphs fit width 162 (pen 161, last extent 167 would exceed):
  // pen after k advances = 7k; char k+1 fits iff 7k+6 <= 162.
  assert.equal(hfChoiceLineCount('A'.repeat(23), 162), 1);
  assert.equal(hfChoiceLineCount('A'.repeat(24), 162), 2);
  assert.deepEqual(wrapChoiceLabel('A'.repeat(24), 162), ['A'.repeat(23), 'A']);
  // Explicit ';' forces a newline; a zero-length label is 0 lines natively.
  assert.equal(hfChoiceLineCount('가;나', 162), 2);
  // Pin moved 2026-09-20: move-back-means native HF_GetByteLenPrintable
  // (0x47434) returns 0 bytes and rowH = 15*0+5 = 5 for an empty label.
  assert.equal(hfChoiceLineCount('', 162), 0);
});

// ---- geometry: 2/3 rows, multiline, endpoints/gaps ----

test('two single-line rows hit the literal vectors x32/y149/y176', () => {
  assert.equal(choiceMenuWidth(240), 176);
  const layout = computeChoiceLayout(W, H, ['가', '나']);
  assert.equal(layout.B, 176);
  assert.equal(layout.L, 2);
  assert.equal(layout.x, 32);
  assert.equal(layout.y, 149);
  assert.deepEqual([layout.rows[0].x, layout.rows[0].y, layout.rows[0].w, layout.rows[0].h], [32, 149, 176, 20]);
  assert.deepEqual([layout.rows[1].x, layout.rows[1].y, layout.rows[1].w, layout.rows[1].h], [32, 176, 176, 20]);
});

test('three rows follow the same literal y formula', () => {
  const layout = computeChoiceLayout(W, H, ['가', '나', '다']);
  const expectedY = Math.floor((400 - 57 - 10 * 3 - 7 * 2 - 11 * 3 - 4 * (3 - 3)) / 2);
  assert.equal(expectedY, 133);
  assert.equal(layout.y, 133);
  assert.deepEqual(layout.rows.map((r) => r.y), [133, 160, 187]);
  assert.ok(layout.rows.every((r) => r.h === 20 && r.w === 176));
});

test('multiline labels grow rows by 15px and keep the 7px gap', () => {
  const long = 'A'.repeat(24);
  const layout = computeChoiceLayout(W, H, [long, '나']);
  assert.equal(layout.rows[0].lineCount, 2);
  assert.equal(layout.rows[0].h, 15 * 2 + 5);
  assert.equal(layout.rows[1].y, layout.rows[0].y + layout.rows[0].h + 7);
  assert.equal(layout.L, 3);
});

test('narrow framebuffer follows the (W-2)&255 branch', () => {
  assert.equal(choiceMenuWidth(200), 198);
  const layout = computeChoiceLayout(200, 400, ['가', '나']);
  assert.equal(layout.B, 198);
  assert.equal(layout.x, Math.floor((200 - 198) / 2));
});

test('plan preserves exact fill/line endpoints and text origin', () => {
  const choice = createNativeChoice({ id: 'geom', labels: ['가', '나'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const row = plan.rows[0];
  assert.deepEqual([row.fill.x, row.fill.y, row.fill.w, row.fill.h], [34, 149, 172, 20]);
  // Approved ROP1-B152 (S10-01): the APK's outer lines stop at y+h-4 (165)
  // leaving asymmetric bottom corners; the port mirrors the top at y+h-3.
  assert.deepEqual([row.outerLeft.x0, row.outerLeft.y0, row.outerLeft.x1, row.outerLeft.y1], [32, 151, 32, 166]);
  assert.deepEqual([row.outerRight.x0, row.outerRight.y0, row.outerRight.x1, row.outerRight.y1], [207, 151, 207, 166]);
  assert.deepEqual([row.innerLeft.x0, row.innerLeft.y0, row.innerLeft.x1, row.innerLeft.y1], [33, 150, 33, 167]);
  assert.deepEqual([row.innerRight.x0, row.innerRight.y0, row.innerRight.x1, row.innerRight.y1], [206, 150, 206, 167]);
  assert.deepEqual([row.text.x, row.text.y, row.text.width], [39, 154, 162]);
});

// ---- native key selection-then-confirm, wrap, one-shot ----

test('arrow/native/ASCII keys wrap; OK confirms once with identity', () => {
  const choice = createNativeChoice({ id: 'keys', labels: ['a', 'b'], quests: [11, 22], W, H });
  assert.equal(choice.snapshot().phase, CHOICE_PHASE_ACTIVE);
  assert.equal(choice.snapshot().selection, 0);
  assert.equal(choice.handleKey('ArrowUp').effect, 'select');
  assert.equal(choice.snapshot().selection, 1);
  assert.equal(choice.handleKey(-1).effect, 'select');
  assert.equal(choice.snapshot().selection, 0);
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  assert.equal(choice.handleKey(50).effect, 'select'); // keyCode 50 ('2') == down
  assert.equal(choice.snapshot().selection, 1);
  assert.equal(choice.handleKey(56).effect, 'select'); // keyCode 56 ('8') == up
  assert.equal(choice.snapshot().selection, 0);
  assert.equal(choice.handleKey('ArrowDown').index, 1);
  assert.equal(choice.handleKey(-2).index, 0); // native -2 == down
  const confirmed = choice.handleKey(-5);
  assert.equal(confirmed.effect, 'confirm');
  assert.equal(confirmed.id, 'keys');
  assert.equal(confirmed.index, 0);
  assert.equal(confirmed.questId, 11);
  assert.equal(choice.snapshot().phase, 8);
  // Repeated keys/taps cannot emit again (phase <= 8 ignores all input).
  assert.equal(choice.handleKey(-5).effect, 'ignored');
  assert.equal(choice.handleKey('ArrowDown').effect, 'ignored');
  assert.equal(choice.handleTap(32, 149).effect, 'ignored');
});

test('host Enter/Space map to native OK; unknown keys are none', () => {
  const a = createNativeChoice({ id: 'enter', labels: ['a', 'b'], W, H });
  assert.equal(a.handleKey('Enter').effect, 'confirm');
  const b = createNativeChoice({ id: 'space', labels: ['a', 'b'], W, H });
  assert.equal(b.handleKey(' ').effect, 'confirm');
  const c = createNativeChoice({ id: 'other', labels: ['a', 'b'], W, H });
  assert.equal(c.handleKey('x').effect, 'none');
});

// ---- pointer: inclusive rectangles, select-then-confirm, gap inert ----

test('touch selects a different row first, confirms the selected row', () => {
  const choice = createNativeChoice({ id: 'touch', labels: ['a', 'b'], W, H });
  // Row 1 painted span is x32..207, y176..195 (Approved ROP1-B28).
  const first = choice.handleTap(100, 180);
  assert.equal(first.effect, 'select');
  assert.equal(first.index, 1);
  const second = choice.handleTap(100, 180);
  assert.equal(second.effect, 'confirm');
  assert.equal(second.index, 1);
  assert.equal(second.id, 'touch');
});

test('touch edges are inclusive; margin and gap do nothing', () => {
  const choice = createNativeChoice({ id: 'edge', labels: ['a', 'b'], W, H });
  // Approved ROP1-B28 (S10-08): MainFrame_isPointInZone 0x4db3c accepts px <= x+w
  // and py <= y+h. EventMgr_drawSelectBar 0x359b0..0x35a0c paints only through
  // x+w-1 and y+h-1, so the port's last hit is (32+176-1, 149+20-1) = (207, 168).
  assert.equal(choice.handleTap(207, 168).effect, 'confirm');
  const past = createNativeChoice({ id: 'past', labels: ['a', 'b'], W, H });
  assert.equal(past.handleTap(208, 169).effect, 'none');
  const gap = createNativeChoice({ id: 'gap', labels: ['a', 'b'], W, H });
  assert.equal(gap.handleTap(100, 172).effect, 'none'); // 7px gap 169..176
  assert.equal(gap.handleTap(10, 10).effect, 'none');
  assert.equal(gap.snapshot().selection, 0);
});

// ---- notebook intents preserve the pending selection ----

test('cancel/7/9 emit typed notebook intents and keep the choice', () => {
  const choice = createNativeChoice({ id: 'nb', labels: ['a', 'b'], W, H });
  choice.handleKey('ArrowDown');
  assert.equal(choice.snapshot().selection, 1);
  const cancel = choice.handleKey(-16);
  assert.equal(cancel.effect, 'notebook');
  assert.equal(cancel.target, 'menu');
  assert.equal(choice.snapshot().selection, 1);
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(choice.handleKey(55).target, 'character');
  assert.equal(choice.handleKey(57).target, 'keyword');
  assert.equal(choice.handleKey('7').target, 'character');
  assert.equal(choice.handleKey('9').target, 'keyword');
  assert.equal(choice.snapshot().selection, 1);
});

// ---- all phases 9..0, emphasis, alpha, one close ----

test('emphasis is 9/7/5 only; alpha fades 4..1', () => {
  assert.equal(emphasizedForPhase(9), true);
  assert.equal(emphasizedForPhase(8), false);
  assert.equal(emphasizedForPhase(7), true);
  assert.equal(emphasizedForPhase(6), false);
  assert.equal(emphasizedForPhase(5), true);
  for (const phase of [4, 3, 2, 1]) assert.equal(emphasizedForPhase(phase), false);
  assert.equal(emphasizedForPhase(0), false);
  for (const phase of [9, 8, 7, 6, 5]) assert.equal(alphaForPhase(phase), 210);
  assert.deepEqual([4, 3, 2, 1].map(alphaForPhase), [160, 110, 60, 10]);
});

test('phase 9 paints without ticking; 8..1 tick once each; 0 closes once', () => {
  const choice = createNativeChoice({ id: 'clock', labels: ['a', 'b'], W, H });
  assert.equal(choice.onPaintSuccess().effect, 'painted');
  assert.equal(choice.snapshot().phase, 9);
  choice.handleKey('Enter');
  const drawn = [];
  for (let i = 0; i < 8; i++) {
    const res = choice.onPaintSuccess();
    assert.equal(res.effect, 'painted');
    drawn.push(res.drawn);
  }
  assert.deepEqual(drawn, [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(choice.snapshot().phase, 0);
  // Phase 0 plans no rows and closes exactly once.
  const closing = buildNativeChoicePlan(choice.snapshot());
  assert.equal(closing.close, true);
  assert.equal(closing.rows.length, 0);
  const close = choice.onPaintSuccess();
  assert.equal(close.effect, 'close');
  assert.equal(close.id, 'clock');
  assert.equal(choice.onPaintSuccess().effect, 'none');
  assert.equal(choice.onPaintSuccess().effect, 'none');
});

test('failed/stale paints never tick: the clock needs a success call', () => {
  const choice = createNativeChoice({ id: 'stale', labels: ['a', 'b'], W, H });
  choice.handleKey('Enter');
  assert.equal(choice.snapshot().phase, 8);
  // No onPaintSuccess call => no advance, even across many frames.
  assert.equal(choice.snapshot().phase, 8);
  choice.onPaintSuccess();
  assert.equal(choice.snapshot().phase, 7);
});

test('unemphasized phases draw every row unselected with no cursor', () => {
  const choice = createNativeChoice({ id: 'fade', labels: ['a', 'b'], W, H });
  choice.handleKey('Enter'); // phase 8: no emphasis
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.equal(plan.emphasized, false);
  assert.equal(plan.alpha, 210);
  assert.ok(plan.rows.every((r) => r.selected === false && r.cursor === null));
  assert.ok(plan.rows.every((r) => r.fill.color === 0 && r.text.color === 57));
});

test('emphasized phase marks only the selected row with cursor + white text', () => {
  const choice = createNativeChoice({ id: 'sel', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.equal(plan.emphasized, true);
  assert.equal(plan.rows[0].selected, true);
  assert.equal(plan.rows[1].selected, false);
  assert.deepEqual(plan.rows[0].cursor, { child: 1, x: 32, y: 149, anchor: 9 });
  assert.equal(plan.rows[0].fill.color, 150);
  assert.equal(plan.rows[0].text.color, 255);
  assert.equal(plan.rows[1].fill.color, 0);
  assert.equal(plan.rows[1].text.color, 57);
});

// ---- identity/owner, stale replacement, teardown ----

test('confirm/close carry immutable identity, not label equality', () => {
  const a = createNativeChoice({ id: 'A', owner: 'o1', labels: ['same', 'labels'], W, H });
  const b = createNativeChoice({ id: 'B', owner: 'o1', labels: ['same', 'labels'], W, H });
  const ca = a.handleKey('Enter');
  const cb = b.handleKey('Enter');
  assert.equal(ca.id, 'A');
  assert.equal(cb.id, 'B');
  assert.notEqual(ca.id, cb.id);
});

test('invalid requests throw before any state exists', () => {
  assert.throws(() => createNativeChoice({ labels: ['a', 'b'], W, H }), /id/);
  assert.throws(() => createNativeChoice({ id: 'x', labels: ['only'], W, H }), /2 or 3/);
  assert.throws(() => createNativeChoice({ id: 'x', labels: ['a', 'b'], opcode: 50, W, H }), /opcode 50/);
  assert.throws(() => createNativeChoice({ id: 'x', labels: ['a', 'b', 'c'], opcode: 51, W, H }), /opcode 51/);
});

test('teardown detaches the controller; later input is inert', () => {
  const choice = createNativeChoice({ id: 'down', labels: ['a', 'b'], W, H });
  choice.teardown();
  assert.equal(choice.isDetached(), true);
  assert.equal(choice.handleKey('Enter').effect, 'detached');
  assert.equal(choice.handleTap(32, 149).effect, 'detached');
  assert.equal(choice.onPaintSuccess().effect, 'detached');
});

test('mount covers exact rows, focuses selection, teardown silences stale taps', () => {
  const choice = createNativeChoice({ id: 'm1', labels: ['aa', 'bb'], W, H });
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const seen = [];
  const mounted = mountNativeChoiceLayer(doc, layer, choice.snapshot(), {
    onSelect: (id, index) => seen.push(['select', id, index]),
    onConfirm: (id, index) => seen.push(['confirm', id, index]),
  });
  const buttons = layer.querySelectorAll('button[data-choice-action="row"]');
  assert.equal(buttons.length, 2);
  assert.equal(buttons[0].textContent, '');
  assert.ok(String(buttons[0].attrs['aria-label']).includes('aa'));
  assert.equal(buttons[0].style.left, `${(32 / 240) * 100}%`);
  assert.equal(buttons[0].style.top, `${(149 / 400) * 100}%`);
  assert.equal(buttons[0].style.width, `${(176 / 240) * 100}%`);
  assert.equal(buttons[0].style.height, `${(20 / 400) * 100}%`);
  assert.equal(mounted.id, 'm1');
  assert.equal(mounted.focused, 'button[data-choice-action="row"][data-index="0"]');
  // Different row selects; the row selected at mount confirms.
  buttons[1].listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen[0], ['select', 'm1', 1]);
  buttons[0].listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen[1], ['confirm', 'm1', 0]);
  // Replacement choice with identical labels gets its own mount; the old
  // mount is torn down and its callbacks stay silent.
  mounted.teardown();
  buttons[0].listeners.click({ stopPropagation() {} });
  assert.equal(seen.length, 2);
  assert.equal(layer.hidden, true);
});

test('remount never duplicates listeners and keeps focus on selection', () => {
  const choice = createNativeChoice({ id: 'rm', labels: ['aa', 'bb'], W, H });
  choice.handleKey('ArrowDown');
  const doc = stubDoc();
  const layer = doc.createElement('div');
  mountNativeChoiceLayer(doc, layer, choice.snapshot(), {});
  assert.equal(layer.children.length, 2);
  const again = mountNativeChoiceLayer(doc, layer, choice.snapshot(), {});
  assert.equal(layer.children.length, 2);
  assert.equal(again.focused, 'button[data-choice-action="row"][data-index="1"]');
  assert.equal(doc.activeElement, layer.querySelector('button[data-choice-action="row"][data-index="1"]'));
});

// ---- missing art fails before visible writes ----

test('missing cursor art or font fails clearly', () => {
  const choice = createNativeChoice({ id: 'art', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.throws(() => validateNativeChoiceAssets(plan, {}), /p\/RMGM/);
  assert.throws(() => validateNativeChoiceAssets(plan, { rmgm: [{ width: 1, height: 1 }, readyCursorArt()] }), /native-bitmap-font/);
  assert.throws(() => validateNativeChoiceAssets(plan, { rmgm: [{}, {}], font: stubFont() }), /p\/RMGM/);
  assert.doesNotThrow(() => validateNativeChoiceAssets(plan, readyAssets()));
});

test('paint performs zero context writes when preflight fails', () => {
  const choice = createNativeChoice({ id: 'pre', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, {}), /p\/RMGM/);
  assert.equal(spy.calls.length, 0);
});

test('successful paint draws fills, inclusive line pixels, text and cursor', () => {
  const choice = createNativeChoice({ id: 'paint', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const out = paintNativeChoice(stubRenderer(spy), plan, readyAssets());
  assert.equal(out.status, 'painted');
  assert.equal(out.drawn, 9);
  // Both rows retain the literal RGB565 fill + 4 endpoint-inclusive lines.
  // Approved ROP1-B152 (S10-01): the outer lines run to y+h-3 (16 rows),
  // mirroring the y+2 start instead of the APK's asymmetric y+h-4.
  // Text still uses fillRect, so inspect the actual pixel read/write bounds
  // rather than accepting a text call as proof that the bars were painted.
  const bounds = [
    [34, 149, 172, 20], [32, 151, 1, 16], [207, 151, 1, 16],
    [33, 150, 1, 18], [206, 150, 1, 18],
    [34, 176, 172, 20], [32, 178, 1, 16], [207, 178, 1, 16],
    [33, 177, 1, 18], [206, 177, 1, 18],
  ];
  assert.deepEqual(spy.calls.filter((c) => c[0] === 'getImageData').map((c) => c.slice(1)), bounds);
  assert.deepEqual(spy.calls.filter((c) => c[0] === 'putImageData').map((c) => c.slice(1)), bounds);
  assert.ok(spy.calls.some((c) => c[0] === 'cursor'));
});

test('paint uses the recovered bitmap font path when available', () => {
  const fontJson = JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8'));
  const font = createBitmapFont(fontJson);
  const choice = createNativeChoice({ id: 'bmp', labels: ['가', '나'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const out = paintNativeChoice({ ctx: spy.ctx, font }, plan, { rmgm: [{ width: 17, height: 16 }, readyCursorArt()], font });
  assert.equal(out.status, 'painted');
  assert.ok(spy.calls.some((c) => c[0] === 'fillRect'));
});

// ---- followup regressions: replacement ownership + ready-image preflight ----

test('replacement mount retires the old callback before old teardown', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const seenA = [];
  const seenB = [];
  const snapA = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountA = mountNativeChoiceLayer(doc, layer, snapA, {
    onSelect: (id, index) => seenA.push(['select', id, index]),
    onConfirm: (id, index) => seenA.push(['confirm', id, index]),
  });
  const savedOldButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  assert.ok(savedOldButton);
  // Same id AND same owner/labels: the new mount still owns the container.
  const snapB = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  mountNativeChoiceLayer(doc, layer, snapB, {
    onSelect: (id, index) => seenB.push(['select', id, index]),
    onConfirm: (id, index) => seenB.push(['confirm', id, index]),
  });
  assert.equal(layer.children.length, 2);
  // The saved detached A button is inert even though A.teardown never ran.
  savedOldButton.listeners.click({ stopPropagation() {} });
  assert.equal(seenA.length, 0);
  assert.equal(seenB.length, 0);
  mountA.teardown();
});

test('same id with a different owner still retires the old callback', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const seenA = [];
  const seenB = [];
  const snapA = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountA = mountNativeChoiceLayer(doc, layer, snapA, {
    onConfirm: (id, index) => seenA.push(['confirm', id, index]),
  });
  const savedOldButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  const snapB = createNativeChoice({ id: 'same-request-id', owner: 'owner-b', labels: ['aa', 'bb'], W, H }).snapshot();
  mountNativeChoiceLayer(doc, layer, snapB, {
    onConfirm: (id, index) => seenB.push(['confirm', id, index]),
  });
  savedOldButton.listeners.click({ stopPropagation() {} });
  assert.equal(seenA.length, 0);
  // The live replacement handler still works exactly once.
  const liveButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  liveButton.listeners.click({ stopPropagation() {} });
  assert.deepEqual(seenB, [['confirm', 'same-request-id', 0]]);
  mountA.teardown();
});

test('old teardown removes only its own nodes and keeps the replacement live', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const snapA = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountA = mountNativeChoiceLayer(doc, layer, snapA, {});
  assert.equal(layer.children.length, 2);
  const snapB = createNativeChoice({ id: 'same-request-id', owner: 'owner-b', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountB = mountNativeChoiceLayer(doc, layer, snapB, {
    onConfirm: (id, index) => { layer.attrs.confirmed = `${id}:${index}`; },
  });
  assert.equal(layer.children.length, 2);
  assert.equal(layer.hidden, false);
  // Retired teardown: B's buttons, visibility, and metadata must survive.
  mountA.teardown();
  assert.equal(layer.children.length, 2);
  assert.equal(layer.hidden, false);
  assert.equal(layer.attrs['data-choice-id'], 'same-request-id');
  assert.equal(layer.attrs['aria-hidden'], undefined);
  const liveButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  liveButton.listeners.click({ stopPropagation() {} });
  assert.equal(layer.attrs.confirmed, 'same-request-id:0');
  // Teardown is idempotent; the live owner's own teardown still hides.
  mountA.teardown();
  assert.equal(layer.children.length, 2);
  assert.equal(layer.hidden, false);
  mountB.teardown();
  assert.equal(layer.children.length, 0);
  assert.equal(layer.hidden, true);
});

test('pending/broken/zero-size/invalid cursor art fails with zero writes', () => {
  const choice = createNativeChoice({ id: 'ready', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const bad = {
    pending: { complete: false, naturalWidth: 9, naturalHeight: 9, tagName: 'IMG' },
    broken: { complete: true, naturalWidth: 0, naturalHeight: 0, tagName: 'IMG' },
    zeroSize: { width: 0, height: 9 },
    invalid: 'p/RMGM#1',
    bare: {},
  };
  for (const [kind, art] of Object.entries(bad)) {
    const assets = { rmgm: [{ width: 17, height: 16 }, art], font: stubFont() };
    assert.throws(() => validateNativeChoiceAssets(plan, assets), /p\/RMGM\[1\] not ready/, kind);
    const spy = spyCtx();
    assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, assets), /not ready/, kind);
    assert.equal(spy.calls.length, 0, kind);
  }
  // Ready image shapes still pass: canvas-like, complete image, bitmap-like.
  for (const art of [
    { width: 9, height: 9 },
    { complete: true, naturalWidth: 9, naturalHeight: 9, tagName: 'IMG' },
    { width: 9, height: 9, close() {} },
  ]) {
    assert.doesNotThrow(() => validateNativeChoiceAssets(plan, { rmgm: [{ width: 1, height: 1 }, art], font: stubFont() }));
  }
});

test('failed preflight never consumes the controller phase clock', () => {
  const choice = createNativeChoice({ id: 'clock-guard', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const assets = { rmgm: [{ width: 17, height: 16 }, { complete: true, naturalWidth: 0, naturalHeight: 0, tagName: 'IMG' }], font: stubFont() };
  assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, assets), /not ready/);
  assert.equal(spy.calls.length, 0);
  // No onPaintSuccess call happened, so phase 9 is untouched.
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(choice.snapshot().confirmed, false);
});

test('canary variants: property-only and forged shapes fail the drawable probe', () => {
  const choice = createNativeChoice({ id: 'canary', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const variants = {
    'plain positive dimensions': { width: 9, height: 9 },
    'forged ready image': { complete: true, naturalWidth: 9, naturalHeight: 9, tagName: 'IMG' },
  };
  for (const [name, art] of Object.entries(variants)) {
    const assets = { rmgm: [{ width: 17, height: 16 }, art], font: stubFont() };
    // Both pass the structural shape pre-check (the admitted hole)...
    assert.doesNotThrow(() => validateNativeChoiceAssets(plan, assets), name);
    // ...but the target-context probe rejects them with a clear error —
    // never a raw production TypeError — and zero visible writes.
    const spy = spyCtx();
    assert.throws(
      () => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, assets),
      (err) => err instanceof Error
        && err.name !== 'TypeError'
        && /not drawable on target context/.test(err.message),
      name,
    );
    assert.ok(spy.calls.some((c) => c[0] === 'createPattern' && c[1] === 'no-repeat'), name);
    assert.equal(visibleWrites(spy.calls).length, 0, name);
  }
  // Failed paints must never consume the phase clock.
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(choice.snapshot().confirmed, false);
});

test('genuine source passes the probe; missing probe is a clear error', () => {
  const choice = createNativeChoice({ id: 'genuine', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const out = paintNativeChoice(stubRenderer(spy), plan, readyAssets());
  assert.equal(out.status, 'painted');
  assert.ok(spy.calls.some((c) => c[0] === 'createPattern' && c[1] === 'no-repeat'));
  assert.ok(visibleWrites(spy.calls).length > 0);
  // A target context without the probe cannot prove drawability: clear
  // unavailable-art error, never a raw exception, no visible writes.
  const bare = spyCtx();
  delete bare.ctx.createPattern;
  assert.throws(
    () => paintNativeChoice({ ctx: bare.ctx, font: stubFont() }, plan, readyAssets()),
    (err) => err instanceof Error && /cannot be validated/.test(err.message),
  );
  assert.equal(visibleWrites(bare.calls).length, 0);
});

// Native rule (S22-01):
// - MainActivity$GameSurface.onTouchEvent (DEX code_item 0x3c878) pc 0x4c emits action 19 (DOWN)
//   and pc 0x85/0x91 calls touchX/touchY (0x3c4f8 / 0x3c548) before queueTouch at pc 0xa4.
// - onHandleEvent (0x56964) -> MainFrame_PointPress (0x4d980) -> MainFrame_setTouchPoint (0x4df0c)
//   latches the actual projected point immediately without substituting row centers.
// - EventMgr_checkTouchSelect (0x35670) evaluates the stored point at EventMgr_Render (0x39744)
//   using MainFrame_isPointInZone (0x4db3c).
// - Port mountNativeChoiceLayer must deliver pointerdown coordinates via pointForEvent/onPoint,
//   swallow the subsequent physical click, and preserve detail-0 keyboard/accessibility clicks.
test('S22-01: physical choice-row pointerdown delivers projected point and swallows click; detail-0 click activates row', () => {
  const choice = createNativeChoice({ id: 's22-choice', labels: ['first', 'second'], W, H });
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const points = [];
  const selects = [];
  const confirms = [];
  let audioUnlocked = false;

  const mounted = mountNativeChoiceLayer(doc, layer, choice.snapshot(), {
    nativePointerPress: true,
    pointForEvent: (event) => ({ x: event.clientX, y: event.clientY }),
    onNativePointerPress: () => { audioUnlocked = true; },
    onPoint: (id, x, y) => points.push([id, x, y]),
    onSelect: (id, index) => selects.push([id, index]),
    onConfirm: (id, index) => confirms.push([id, index]),
  });

  const buttons = layer.querySelectorAll('button[data-choice-action="row"]');
  assert.equal(buttons.length, 2);

  // 1. Pointerdown on row 1 button at (120, 175) delivers (120, 175) immediately
  buttons[1].listeners.pointerdown({ pointerId: 1, button: 0, clientX: 120, clientY: 175, stopPropagation() {} });
  assert.deepEqual(points, [['s22-choice', 120, 175]]);
  assert.equal(audioUnlocked, true);
  assert.equal(selects.length, 0);
  assert.equal(confirms.length, 0);

  // 2. Subsequent physical click (detail: 1) is swallowed and does not trigger onSelect/onConfirm
  let prevented = false;
  buttons[1].listeners.click({ detail: 1, pointerId: 1, preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true);
  assert.equal(selects.length, 0);
  assert.equal(confirms.length, 0);

  // 3. Accessibility / keyboard click (detail: 0) activates row selection/confirmation
  buttons[1].listeners.click({ detail: 0, stopPropagation() {} });
  assert.deepEqual(selects, [['s22-choice', 1]]);
  assert.equal(confirms.length, 0);

  // 4. Stale mount or non-interactive phase ignores pointerdown
  mounted.teardown();
  buttons[1].listeners.pointerdown({ pointerId: 2, button: 0, clientX: 120, clientY: 180, stopPropagation() {} });
  assert.equal(points.length, 1);
});
