import test from 'node:test';
import assert from 'node:assert/strict';
import { rop2DisplayGeometry, attachRop2Display } from '../src/render/rop1-display.js';

// NativeBridge_surfaceChanged -> display configuration @arm64:0x1a9dc0:
// 0x1a9e64..0x1a9ea4 computes scale = min(W/240, H/400);
// fcvtzu at 0x1a9eb8 and 0x1a9ec0 truncates drawing offsets to integer.
// Texture2D C1 @0x81310..0x81378 positions the quad using these integer offsets.
// FixedRenderGeometry.<init> @DEX:0x3c62c retains floating margins (97.5 / 98.5).
test('S22-03: rop2DisplayGeometry matches native integer draw offsets and float margins', () => {
  // Surface 390x845: drawn height = 650, top offset = 97, top margin = 97, bottom margin = 98
  const geom390 = rop2DisplayGeometry(390, 845);
  assert.equal(geom390.scale, 1.625);
  assert.equal(geom390.drawX, 0);
  assert.equal(geom390.drawY, 97);
  assert.equal(geom390.marginX, 0);
  assert.equal(geom390.marginY, 97.5);

  // Surface 393x852: drawn height = 655, top offset = 98
  const geom393 = rop2DisplayGeometry(393, 852);
  assert.equal(geom393.scale, Math.fround(1.6375));
  assert.equal(geom393.drawX, 0);
  assert.equal(geom393.drawY, 98);
  assert.equal(geom393.marginX, 0);
  assert.equal(geom393.marginY, 98.5);
});

test('S22-03: attachRop2Display positions wrap at integer drawing origin', () => {
  const stage = {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 845 }),
  };
  const wrap = {
    style: {},
    closest: (selector) => (selector === '.stage' ? stage : null),
  };
  const canvas = {
    width: 240,
    height: 400,
    style: {},
    closest: (selector) => (selector === '.frame-wrap' ? wrap : null),
    ownerDocument: {
      documentElement: { dataset: {} },
      defaultView: {
        devicePixelRatio: 1,
        getComputedStyle: () => ({
          paddingLeft: '0px',
          paddingRight: '0px',
          paddingTop: '0px',
          paddingBottom: '0px',
        }),
        addEventListener: () => {},
        matchMedia: () => ({ addEventListener: () => {} }),
      },
    },
  };

  const layout = attachRop2Display(canvas);
  assert.ok(layout);
  assert.equal(wrap.style.position, 'absolute');
  assert.equal(wrap.style.top, '97px');
  assert.equal(wrap.style.left, '0px');
  assert.equal(wrap.style.width, '390px');
  assert.equal(wrap.style.height, '650px');
});

test('S22-03: base fails - CSS flex centering leaves fractional top 97.5 instead of integer 97', () => {
  // At base, CSS flexbox centering places .frame-wrap at:
  const baseFlexTop = (845 - 650) / 2;
  assert.equal(baseFlexTop, 97.5, 'base flex centering leaves fractional 97.5px');

  // Native ARM64 Texture2D quad truncates to 97:
  const nativeDrawY = rop2DisplayGeometry(390, 845).drawY;
  assert.equal(nativeDrawY, 97, 'native APK truncates offset to 97');
  assert.notEqual(baseFlexTop, nativeDrawY);
});
