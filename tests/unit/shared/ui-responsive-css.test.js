/**
 * [P5-UI-06 / P6-UI-25] Responsive viewport + fullview CSS contracts.
 *
 * Pins the stylesheet half of the fixes:
 *  - Pack 6 normal play has the canonical 5:3 (1280x768) present and the
 *    화면 전체 present keyed on the attribute rop6ApplyFullView actually
 *    writes: canvas.dataset.rop6OptFullview -> data-rop6-opt-fullview="1"
 *    on canvas#game (NOT an html-level data-rop6-fullview flag).
 *  - Narrow portrait phones fill the viewport with the stage while the
 *    wrapper/canvas keep the uniform 960/640 (pack 5) and 1280/768 (pack 6)
 *    native ratios; portrait never inherits the fullview stretch.
 *  - The protected packs 1..4 / [data-inspect="1"] geometry is untouched and
 *    the pure-player shell hiding still wins outside ?inspect=1.
 *  - [W9 css-seals] X-05 generalizes #boot-loading to every pack, X-06 /
 *    P4-G11 extends the focus ring to packs 2..4, P1-G04 uses auto
 *    image-rendering for pack 1 below 400px height, and P5-G13 adds a
 *    non-blocking pack-5 portrait rotation hint — none of which moves
 *    any protected geometry (the pack 1..4 blanket ban below strips
 *    exactly the two reviewed exceptions, then still holds).
 *
 * The coordinate contract is textual on purpose: both packs project pointer
 * coordinates per axis from getBoundingClientRect()
 * (rop5 clientToLogical; rop6 canvasPoint -> rop6ToDesign), so the canvas box
 * must keep the design ratio it is projected against. Stretching one axis
 * (aspect-ratio: auto inside a tall portrait viewport) would make every touch
 * target land off the painted control, so no object-fit/transform
 * compensation may be introduced either.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CSS_PATH = fileURLToPath(new URL('../../../public/styles.css', import.meta.url));
const ROP6_SRC_PATH = fileURLToPath(new URL('../../../src/packs/rop6/host/overlays.js', import.meta.url));

const rawCss = readFileSync(CSS_PATH, 'utf8');
const css = rawCss
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .trim();

/** Slice the balanced `{...}` body after `header {` in `source`. */
function blockAfter(header, source = css) {
  const marker = `${header} {`;
  const at = source.indexOf(marker);
  assert.notEqual(at, -1, `CSS block present: ${header}`);
  const open = at + marker.length - 1;
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`unclosed CSS block: ${header}`);
}

// The appended block starts at the first Pack-6 normal-mode rule. Scoping the
// new-rule assertions here keeps them from accidentally matching the runtime
// fit strings or the protected diagnostic sections above.
const responsiveStart = css.indexOf('html[data-pack="6"]:not([data-inspect="1"]) .frame-wrap');
assert.notEqual(responsiveStart, -1, 'appended responsive Pack-6 rules present');
const responsive = css.slice(responsiveStart);

test('Pack 6 normal play keeps the canonical 5:3 (1280x768) present', () => {
  const wrap = blockAfter('html[data-pack="6"]:not([data-inspect="1"]) .frame-wrap', responsive);
  assert.match(wrap, /width: min\(100vw, calc\(100svh \* \(1280 \/ 768\)\)\);/, 'svh 5:3 width fit');
  assert.match(wrap, /aspect-ratio: 1280 \/ 768;/, '5:3 wrapper ratio');
  assert.match(wrap, /min-width: 0;/, 'flex shrink safety');

  const dvhSupports = blockAfter('@supports (width: min(100vw, calc(100dvh * (1280 / 768))))', responsive);
  assert.match(
    dvhSupports,
    /html\[data-pack="6"\]:not\(\[data-inspect="1"\]\) \.frame-wrap/,
    'dvh override stays normal-mode scoped',
  );
  assert.match(dvhSupports, /width: min\(100vw, calc\(100dvh \* \(1280 \/ 768\)\)\);/, 'dvh 5:3 width fit');

  const canvas = blockAfter('html[data-pack="6"]:not([data-inspect="1"]) canvas#game', responsive);
  assert.match(canvas, /aspect-ratio: 1280 \/ 768;/, 'canvas keeps the 5:3 present');
});

test('Pack 6 화면 전체 keys on the attribute rop6ApplyFullView actually writes', () => {
  const src = readFileSync(ROP6_SRC_PATH, 'utf8');
  assert.match(
    src,
    /canvas\.dataset\.rop6OptFullview = String\((?:c\.)?rop6OptRate\.fullview\);/,
    'source writes canvas.dataset.rop6OptFullview',
  );
  assert.match(src, /rop6DsSet\('rop6OptFullview'/, 'source publishes rop6OptFullview');

  // dataset.rop6OptFullview === attribute data-rop6-opt-fullview (camelCase
  // data-* mapping). The selector must target that exact attribute on the canvas.
  const fullviewAttr = 'canvas#game[data-rop6-opt-fullview="1"]';
  assert.ok(responsive.includes(fullviewAttr), 'fullview selector uses data-rop6-opt-fullview on canvas#game');
  assert.ok(
    !/html\[data-pack="6"\][^{}]*\[data-rop6-fullview="1"\]/.test(responsive),
    'no dead html-level data-rop6-fullview selector',
  );

  // The viewport fill is structurally LANDSCAPE-ONLY: a portrait phone that
  // publishes fullview=1 during Title/ScreenRate boot must never inherit the
  // aspect-ratio: auto / height: 100dvh stretch.
  const landscape = blockAfter('@media (orientation: landscape)', responsive);
  const outsideLandscape = responsive.replace(landscape, '');
  assert.doesNotMatch(outsideLandscape, /aspect-ratio: auto;/, 'no fullview stretch outside landscape');
  assert.doesNotMatch(outsideLandscape, /data-rop6-opt-fullview="1"/, 'fullview fill selectors live only in the landscape media');

  const stage = blockAfter(
    'html[data-pack="6"]:not([data-inspect="1"]) .stage:has(canvas#game[data-rop6-opt-fullview="1"])',
    landscape,
  );
  assert.match(stage, /width: 100vw;/, 'fullview stage fills the width');
  assert.match(stage, /height: 100svh;/, 'fullview stage fills the small viewport height');
  assert.match(stage, /padding: 0;/, 'no safe-area padding blocks the full present');
  assert.match(stage, /overflow: hidden;/, 'no document scroll around the full present');

  const dvhSupports = blockAfter('@supports (height: 100dvh)', landscape);
  assert.match(
    dvhSupports,
    /\.stage:has\(canvas#game\[data-rop6-opt-fullview="1"\]\)/,
    'dvh support stays fullview scoped',
  );
  assert.match(dvhSupports, /height: 100dvh;/, 'fullview stage uses the dynamic viewport height');

  const wrap = blockAfter(
    'html[data-pack="6"]:not([data-inspect="1"]) .frame-wrap:has(canvas#game[data-rop6-opt-fullview="1"])',
    landscape,
  );
  assert.match(wrap, /width: 100vw;/, 'fullview wrapper fills the width');
  assert.match(wrap, /height: 100svh;/, 'fullview wrapper fills the small viewport height');
  assert.match(wrap, /height: 100dvh;/, 'fullview wrapper fills the dynamic viewport height');
  assert.match(wrap, /aspect-ratio: auto;/, 'fullview wrapper drops the 5:3 ratio on landscape');

  const canvas = blockAfter(
    'html[data-pack="6"]:not([data-inspect="1"]) canvas#game[data-rop6-opt-fullview="1"]',
    landscape,
  );
  assert.match(canvas, /width: 100%;/, 'fullview canvas fills the wrapper width');
  assert.match(canvas, /height: 100%;/, 'fullview canvas fills the wrapper height');
  assert.match(canvas, /aspect-ratio: auto;/, 'fullview canvas box equals the live rect on landscape');
  assert.doesNotMatch(canvas, /object-fit|transform|rotate/, 'no aspect compensation: the whole rect maps to design space');
});

test('narrow portrait phones keep uniform canvas ratios for packs 5 and 6 only', () => {
  const media = blockAfter('@media (max-width: 767px) and (orientation: portrait)', responsive);

  const stage = blockAfter(
    'html[data-pack="5"]:not([data-inspect="1"]) .stage, html[data-pack="6"]:not([data-inspect="1"]) .stage',
    media,
  );
  assert.match(stage, /display: flex;/, 'portrait stage is the centered flex container');
  assert.match(stage, /align-items: center;/, 'frame centered vertically');
  assert.match(stage, /justify-content: center;/, 'frame centered horizontally');
  assert.match(stage, /width: 100%;/, 'stage takes the visual viewport width');
  assert.match(stage, /max-width: 100vw;/, 'no horizontal overflow past the viewport');
  assert.match(stage, /height: 100svh;/, 'small viewport height');
  assert.match(stage, /height: 100dvh;/, 'dynamic viewport height where supported');
  assert.match(stage, /min-height: 0;/, 'stage never grows past the viewport');
  assert.match(stage, /padding: 0;/, 'no safe-area padding shrinks the frame');
  assert.match(stage, /overflow: hidden;/, 'the letterbox never scrolls the document');

  for (const [pack, ratio] of [['5', '960 / 640'], ['6', '1280 / 768']]) {
    const wrap = blockAfter(`html[data-pack="${pack}"]:not([data-inspect="1"]) .frame-wrap`, media);
    assert.match(wrap, /width: 100%;/, `pack ${pack} frame is width-bound`);
    assert.match(wrap, /max-width: 100vw;/, `pack ${pack} frame never overflows horizontally`);
    assert.match(wrap, /height: auto;/, `pack ${pack} frame derives height from the ratio`);
    assert.match(wrap, /max-height: 100svh;/, `pack ${pack} frame fits the small viewport`);
    assert.match(wrap, /max-height: 100dvh;/, `pack ${pack} frame fits the dynamic viewport`);
    assert.ok(wrap.includes(`aspect-ratio: ${ratio};`), `pack ${pack} frame keeps its native ratio`);
    assert.doesNotMatch(wrap, /aspect-ratio: auto;/, `pack ${pack} frame never follows the stretched rect`);
    assert.doesNotMatch(wrap, /height: 100%;/, `pack ${pack} frame never fills the viewport height`);

    const canvas = blockAfter(`html[data-pack="${pack}"]:not([data-inspect="1"]) canvas#game`, media);
    assert.match(canvas, /width: 100%;/, `pack ${pack} canvas fills the uniform frame width`);
    assert.match(canvas, /height: 100%;/, `pack ${pack} canvas fills the uniform frame height`);
    assert.ok(canvas.includes(`aspect-ratio: ${ratio};`), `pack ${pack} canvas keeps its native ratio`);
    assert.doesNotMatch(canvas, /aspect-ratio: auto;/, `pack ${pack} canvas never drops the native ratio`);
    assert.doesNotMatch(canvas, /object-fit|transform|rotate/, `pack ${pack} pointer projection stays per-axis`);
  }

  // Packs 1..4 must never inherit the portrait rules.
  assert.doesNotMatch(media, /data-pack="[1-4]"/, 'portrait override is scoped away from packs 1-4');

  // [P5-G13] Packs 5/6 portrait rotation hint: a non-blocking pill below
  // the canvas; it sizes/moves neither stage nor canvas.
  const hintHeader =
    'html[data-pack="5"]:not([data-inspect="1"]) .stage::after, html[data-pack="6"]:not([data-inspect="1"]) .stage::after';
  const hintAt = media.indexOf(hintHeader);
  assert.notEqual(hintAt, -1, `CSS block present: ${hintHeader}`);
  const hintPrefix = media.slice(0, hintAt).trimEnd();
  assert.ok(
    hintPrefix === '' || hintPrefix.endsWith('}'),
    'rotation hint selector group starts a rule',
  );
  const hint = blockAfter(hintHeader, media);
  assert.doesNotMatch(
    media.replace(hintHeader, ''),
    /\.stage::?after/,
    'rotation hint has no extra selector or bare fallback',
  );
  assert.match(hint, /content: '가로 화면으로 돌리면 더 크게 플레이할 수 있습니다';/, 'P5-G13 rotation hint copy');
  assert.match(hint, /pointer-events: none;/, 'hint never blocks touch projection');
  assert.doesNotMatch(hint, /aspect-ratio|object-fit|transform|rotate/, 'hint never alters the canvas box');

  assert.doesNotMatch(media, /aspect-ratio: auto;/, 'portrait boxes never follow the stretched live rect');
  assert.doesNotMatch(media, /data-rop6-opt-fullview/, 'landscape fullview never overrides portrait containment');
});

test('pure-player canvas focus ring is crisp and layout-neutral', () => {
  // X-06 / P4-G11: packs 2-6 share the ring; pack 1 keeps outline:none.
  const focusHeader = 'html[data-pack="2"]:not([data-inspect="1"]) canvas#game:focus-visible, html[data-pack="3"]:not([data-inspect="1"]) canvas#game:focus-visible, html[data-pack="4"]:not([data-inspect="1"]) canvas#game:focus-visible, html[data-pack="5"]:not([data-inspect="1"]) canvas#game:focus-visible, html[data-pack="6"]:not([data-inspect="1"]) canvas#game:focus-visible';
  const focus = blockAfter(focusHeader, responsive);
  assert.doesNotMatch(focusHeader, /data-pack="1"/, 'pack 1 is excluded from the pure-player ring');
  assert.match(focus, /outline: 3px solid var\(--accent\);/, '3px accent outline');
  assert.match(focus, /outline-offset: -3px;/, 'inset ring cannot overflow or move the canvas rect');
  assert.doesNotMatch(focus, /position|width:|height:|margin:|transform/, 'focus styling never changes the hit rect');
});

test('cross-pack boot-loading indicator is generalized (X-05)', () => {
  assert.ok(css.includes('html[data-pack] #boot-loading {'), 'X-05 generalized boot gate present');
  assert.doesNotMatch(css, /html\[data-pack="1"\] #boot-loading/, 'pack-1-only boot gate removed');
  const boot = blockAfter('html[data-pack] #boot-loading');
  assert.match(boot, /inset: 0;/, 'boot indicator covers the frame');
  assert.match(boot, /pointer-events: none;/, 'boot indicator never blocks the canvas');
});

test('Pack 1 sub-400px height uses auto image-rendering (P1-G04)', () => {
  const media = blockAfter('@media (max-height: 399px)', responsive);
  const canvas = blockAfter('html[data-pack="1"]:not([data-inspect="1"]) canvas#game', media);
  assert.match(canvas, /image-rendering: auto;/, 'sub-1.0x downscale keeps glyph strokes');
  assert.doesNotMatch(canvas, /aspect-ratio|width:|height:|object-fit|transform/, 'P1-G04 never changes pack-1 geometry');
  assert.match(css, /canvas#game \{[^}]*image-rendering: pixelated;/, 'pixelated rendering preserved at >= 400px height');
});

test('protected Pack 1..4 and [data-inspect="1"] geometry remains intact', () => {
  const anchors = [
    'html[data-pack="1"]:not([data-inspect="1"]) .stage',
    'html[data-pack="1"]:not([data-inspect="1"]) .frame-wrap',
    'html[data-pack="2"]:not([data-inspect="1"]) .stage',
    'html[data-pack="2"]:not([data-inspect="1"]) .frame-wrap',
    'html[data-pack="4"] .frame-wrap',
    'html[data-pack="4"] canvas#game',
    'html[data-pack="5"] .frame-wrap',
    'html[data-pack="5"] canvas#game',
    'html[data-inspect="1"] .frame-wrap',
    'html[data-pack="5"][data-inspect="1"] .frame-wrap',
    'html[data-pack="6"][data-inspect="1"] .frame-wrap',
    'html[data-pack="6"][data-inspect="1"] canvas#game',
    'html[data-pack="6"][data-inspect="1"] .stage',
    'html[data-pack="6"][data-inspect="1"] #rop6-shell',
  ];
  for (const selector of anchors) {
    assert.notEqual(css.indexOf(`${selector} {`), -1, `legacy selector kept: ${selector}`);
  }

  const pack1 = blockAfter('html[data-pack="1"]:not([data-inspect="1"]) .frame-wrap');
  assert.match(pack1, /width: min\(var\(--rop1-content-width\), calc\(var\(--rop1-content-height\) \* 0\.6\)\);/, 'pack-1 fit unchanged');

  const pack5Inspect = blockAfter('html[data-pack="5"][data-inspect="1"] .frame-wrap');
  assert.match(pack5Inspect, /max-width: 720px;/, 'pack-5 inspect cap unchanged');

  const pack6Inspect = blockAfter('html[data-pack="6"][data-inspect="1"] .frame-wrap');
  assert.match(
    pack6Inspect,
    /width: min\(92vw, calc\(\(100vh - 24px\) \* \(1280 \/ 768\)\), 720px\);/,
    'pack-6 inspect width unchanged',
  );
  assert.match(pack6Inspect, /max-width: 720px;/, 'pack-6 inspect cap unchanged');

  const inspectBody = blockAfter('html[data-pack="6"][data-inspect="1"] body');
  assert.match(inspectBody, /flex-wrap: wrap;/, 'pack-6 inspect body layout unchanged');

  // The appended region itself must contain no pack 1..4 geometry rule.
  // Reviewed W9 exceptions: X-06/P4-G11 adds packs 2-4 to the focus ring
  // and P1-G04 adds a pack-1 image-rendering rule at sub-400px heights;
  // neither touches stage/frame/canvas geometry. Strip exactly those
  // two rules, then the blanket ban still holds for everything else.
  let guardedResponsive = responsive;
  const focusStart = guardedResponsive.indexOf('html[data-pack="2"]:not([data-inspect="1"]) canvas#game:focus-visible');
  assert.notEqual(focusStart, -1, 'X-06 pack 2..6 focus selector present');
  const focusEnd = guardedResponsive.indexOf('}', focusStart);
  assert.notEqual(focusEnd, -1, 'X-06 focus rule closes');
  guardedResponsive = guardedResponsive.slice(0, focusStart) + guardedResponsive.slice(focusEnd + 1);
  const p1Start = guardedResponsive.indexOf('@media (max-height: 399px)');
  assert.notEqual(p1Start, -1, 'P1-G04 max-height media present');
  const p1Canvas = guardedResponsive.indexOf('html[data-pack="1"]:not([data-inspect="1"]) canvas#game {', p1Start);
  assert.notEqual(p1Canvas, -1, 'P1-G04 pack-1 canvas rule present');
  const p1CanvasEnd = guardedResponsive.indexOf('}', p1Canvas);
  const p1MediaEnd = guardedResponsive.indexOf('}', p1CanvasEnd + 1);
  assert.ok(p1CanvasEnd > p1Canvas && p1MediaEnd > p1CanvasEnd, 'P1-G04 media closes');
  guardedResponsive = guardedResponsive.slice(0, p1Start) + guardedResponsive.slice(p1MediaEnd + 1);
  assert.doesNotMatch(guardedResponsive, /data-pack="[1-4]"/, 'new rules never touch packs 1-4 geometry (X-06 focus and P1-G04 image-rendering excepted above)');
});

test('pure-player shell hiding still wins outside ?inspect=1', () => {
  const hidden = blockAfter(
    'html:not([data-inspect="1"]) #rop4-shell, html:not([data-inspect="1"]) #rop5-shell, html:not([data-inspect="1"]) #rop6-shell',
  );
  assert.match(hidden, /display: none;/, '#rop4/#rop5/#rop6 shells stay out of layout');

  // The focus ring must not reintroduce those shells into the Tab order.
  assert.doesNotMatch(responsive, /#rop[456]-shell[^{}]*\{[^{}]*display: (?!none)/, 'no shell display override added');
});
