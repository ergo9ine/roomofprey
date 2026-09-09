/** PKG-G shell frame fit (R18/R19/R63) + standalone presentation (R20/R64).
 *
 * Behavioral tests over the side-effect-free production helper
 * (`src/ui/frame-shell.js`, the same implementation `src/app.js`
 * re-exports) plus static supplements for the CSS/HTML shell contract,
 * which has no other executable seam under Node.
 *
 * Native evidence: v4 classes.dex MainActivity$GameSurface.onSurfaceChanged
 * (code_off 248280): touchScale = min(w/240, h/400), centered margins;
 * immersive black FrameLayout; portrait screenOrientation=1; APK label
 * '검은방 밀실탈출' + launcher icon res/9T.png. V6 host fit awaits W3/W5.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  frameSizeForViewport,
  FRAME_STAGE_PADDING_PX,
  FRAME_ASPECT,
  INSPECT_FRAME_MAX_WIDTH_PX,
} from '../src/ui/frame-shell.js';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');
const html = readFileSync(join(here, '..', 'public', 'index.html'), 'utf8');

const approx = (actual, expected, eps = 0.75) => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `expected ~${expected}, got ${actual}`,
  );
};

test('phone 412x915 fills the width and centers (native min(w/240,h/400))', () => {
  const fit = frameSizeForViewport(412, 915);
  assert.ok(fit, 'fits');
  approx(fit.width, 412);
  approx(fit.height, 412 / 0.6);
  approx(fit.width / fit.height, 0.6, 0.002);
  approx(fit.marginX, 0);
  approx(fit.marginY, (915 - fit.height) / 2);
  approx(fit.bottom, fit.marginY + fit.height);
  assert.ok(fit.bottom <= 915.75, `frame bottom ${fit.bottom} inside viewport`);
});

test('short viewport uses the small (svh) height: 375x667 with svh 553', () => {
  const fit = frameSizeForViewport(375, 667, 553);
  assert.ok(fit, 'fits');
  approx(fit.width, 553 * 0.6);
  approx(fit.height, 553);
  approx(fit.marginY, 0);
});

test('landscape 844x390 fits the height band', () => {
  const fit = frameSizeForViewport(844, 390);
  assert.ok(fit, 'fits');
  approx(fit.width, 390 * 0.6);
  approx(fit.height, 390);
});

test('visualViewport height wins when no explicit override is passed', () => {
  const scope = globalThis;
  const prev = scope.visualViewport;
  scope.visualViewport = { height: 553 };
  try {
    const fit = frameSizeForViewport(375, 667);
    approx(fit.width, 553 * 0.6);
    approx(fit.height, 553);
  } finally {
    if (prev === undefined) delete scope.visualViewport;
    else scope.visualViewport = prev;
  }
});

test('degenerate viewports refuse instead of inventing geometry', () => {
  assert.equal(frameSizeForViewport(0, 0), null);
  assert.equal(frameSizeForViewport(-10, 320), null);
  assert.equal(frameSizeForViewport(NaN, 320), null);
  assert.equal(FRAME_ASPECT, 0.6);
  assert.equal(typeof FRAME_STAGE_PADDING_PX, 'number');
});

test('CSS sizes the frame from the small/dynamic viewport (shell supplement)', () => {
  assert.ok(css.includes('min(100vw, calc(100svh * 0.6))'), 'svh fit present');
  assert.ok(css.includes('min(100vw, calc(100dvh * 0.6))'), 'dvh fit present');
  // The 360px cap lives ONLY in the ?inspect=1 diagnostic override now;
  // normal play keeps the native full-height fit.
  const normalCss = css.slice(0, css.indexOf('html[data-inspect="1"] .frame-wrap'));
  assert.ok(normalCss.length > 0, 'diagnostic override present');
  assert.ok(!normalCss.includes('max-width: 360px'), '360px cap removed from normal play');
  assert.ok(css.includes('justify-content: center'), 'frame centered');
  assert.ok(css.includes('aspect-ratio: 240 / 400'), '240:400 ratio kept');
  assert.ok(css.includes('image-rendering: pixelated'), 'pixelated kept');
  assert.ok(css.includes('env(safe-area-inset-bottom'), 'safe-area padding present');
});

test('diagnostic mode bounds the frame so panels stay reachable (?inspect=1)', () => {
  assert.equal(INSPECT_FRAME_MAX_WIDTH_PX, 360);
  // 1280x800 QA desktop: bounded 360x600 frame, top-aligned under the
  // 12px stage padding, leaving room for the minimap/panel stack below.
  const fit = frameSizeForViewport(1280, 800, undefined, { inspect: true });
  assert.ok(fit, 'fits');
  approx(fit.width, 360);
  approx(fit.height, 600);
  approx(fit.width / fit.height, 0.6, 0.002);
  assert.ok(fit.bottom <= 800, `diagnostic frame bottom ${fit.bottom} inside viewport`);
  assert.ok(fit.bottom <= 616, `close control band reachable (${fit.bottom})`);
  // Normal mode on the same viewport keeps the native full-height fit.
  const normal = frameSizeForViewport(1280, 800);
  approx(normal.width, 480);
  approx(normal.height, 800);
  // Diagnostic CSS override mirrors the helper math exactly.
  const override = css.slice(css.indexOf('html[data-inspect="1"] .frame-wrap'));
  assert.ok(override.includes('min(92vw, calc((100vh - 24px) * 0.6), 360px)'), 'bounded width restored');
  assert.ok(override.includes('max-width: 360px'), 'cap restored');
  assert.ok(override.includes('margin: 0'), 'top-aligned, not vertically centered');
});

test('CSS blocks pull-to-refresh, overscroll and tap feedback (shell supplement)', () => {
  assert.ok(css.includes('overscroll-behavior: none'), 'overscroll blocked');
  assert.ok(css.includes('touch-action: none'), 'press-only touch present');
  assert.ok(
    !/canvas#game\s*{[^}]*touch-action:\s*manipulation/.test(css),
    'canvas no longer allows pan',
  );
  assert.ok(css.includes('-webkit-tap-highlight-color: transparent'), 'no tap flash');
  assert.ok(css.includes('-webkit-touch-callout: none'), 'no callout');
});

test('standalone presentation metadata matches the original app', () => {
  assert.ok(html.includes('<title>검은방 밀실탈출</title>'), 'tab title is the APK label');
  assert.ok(html.includes('>검은방 밀실탈출</h1>'), 'h1 consistent with title');
  assert.ok(!html.includes('웹 포팅 (개발 중)'), 'dev caption gone');
  assert.ok(html.includes('rel="manifest"'), 'manifest linked');
  assert.ok(html.includes('rel="icon"'), 'icon linked');
  assert.ok(html.includes('name="theme-color"'), 'theme-color present');
  assert.ok(html.includes('apple-mobile-web-app-capable'), 'iOS standalone hint present');
  assert.ok(html.includes('user-scalable=no'), 'zoom hint present');
  const manifest = JSON.parse(
    readFileSync(join(here, '..', 'public', 'manifest.webmanifest'), 'utf8'),
  );
  assert.equal(manifest.name, '검은방 밀실탈출');
  assert.equal(manifest.display, 'fullscreen');
  assert.equal(manifest.orientation, 'portrait');
  assert.equal(String(manifest.background_color).toLowerCase(), '#000000');
  assert.equal(String(manifest.theme_color).toLowerCase(), '#000000');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'icons listed');
  for (const icon of manifest.icons) {
    assert.ok(
      existsSync(join(here, '..', 'public', icon.src)),
      `manifest icon on disk: ${icon.src}`,
    );
  }
});
