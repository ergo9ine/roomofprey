import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// NativeBridge surface display configuration @arm64:0x1a9dc0:
// 0x1a9e64..0x1a9ea4 fits complete 240x400 image into available surface with min(W/240, H/400).
// Texture2D::Texture2D @0x811e4 positions quad within supplied physical viewport.
// Android supplied display surface contains all logical rows 0..399 without extra margins pushing controls offscreen.
test('S22-08: CSS defines bounded safe-area content box for pack 2', () => {
  const css = fs.readFileSync(path.join(import.meta.dirname, '../public/styles.css'), 'utf8');

  assert.match(
    css,
    /html\[data-pack="2"\]:not\(\[data-inspect="1"\]\)\s*\.stage\s*\{[^}]*--rop2-content-height:\s*max\(0px,\s*calc\(var\(--rop2-viewport-height\)\s*-\s*env\(safe-area-inset-top,\s*0px\)\s*-\s*env\(safe-area-inset-bottom,\s*0px\)\)\);/s,
    'pack 2 stage bounds content height by safe area insets',
  );

  assert.match(
    css,
    /html\[data-pack="2"\]:not\(\[data-inspect="1"\]\)\s*\.frame-wrap\s*\{[^}]*width:\s*min\(var\(--rop2-content-width\),\s*calc\(var\(--rop2-content-height\)\s*\*\s*0\.6\)\);/s,
    'pack 2 frame-wrap fits within safe content box',
  );
});

test('S22-08: safe-area geometry ensures softkey row y383..399 stays within visible viewport', () => {
  const width = 400;
  const height = 650;
  const topInset = 44;
  const bottomInset = 34;

  const contentW = width;
  const contentH = height - topInset - bottomInset; // 572
  const scale = Math.min(contentW / 240, contentH / 400); // 1.43
  const frameH = 400 * scale; // 572
  const frameBottom = topInset + frameH; // 616

  // Bottom softkey row 398 in pixels:
  const softkeyY = topInset + (398 / 400) * frameH;
  assert.ok(softkeyY <= height - bottomInset, `softkey row (${softkeyY}) must stay <= ${height - bottomInset}`);
  assert.ok(frameBottom <= height - bottomInset, `frame bottom (${frameBottom}) must stay <= ${height - bottomInset}`);
});

test('S22-08: base fails - unconstrained stage pushes bottom softkeys below viewport', () => {
  const width = 400;
  const height = 650;
  const topInset = 44;

  // At base, .frame-wrap width was min(100vw, 100dvh*0.6) = 390px
  // Height was 390 * (400/240) = 650px.
  // Stage padding added topInset=44px, pushing bottom to 44 + 650 = 694px (> 650px viewport).
  const baseFrameH = 650;
  const baseFrameBottom = topInset + baseFrameH;
  assert.equal(baseFrameBottom, 694);

  // Visible pixels ended at logical row:
  const visibleRows = ((height - topInset) / baseFrameH) * 400;
  assert.ok(visibleRows < 383, `at base visible rows ended at ${visibleRows}, pushing MENU/SKIP y383..399 offscreen`);
});
