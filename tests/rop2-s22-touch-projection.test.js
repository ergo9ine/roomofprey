import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { rop2DisplayGeometry, rop2DisplayPoint } from '../src/render/rop1-display.js';
import { loadFunctions } from './helpers/host-input-source.js';

// DEX FixedRenderGeometry.<init> @0x3c62c computes float32 scale and margins.
// FixedRenderGeometry.touchX DEX @0x3c4f8 / touchY DEX @0x3c548:
// float32 mul, div, sub, div, float-to-int truncation, clamp 0..239 / 0..399.
// EventMgr_checkTouchPoint @0x39b04, MainFrame_checkPointSoftKey2 @0x5baa0..0x5bac0:
// Right softkey (SKIP / '#') requires x >= 198 and y >= 383.
test('S22-02: pack-2 touch projection preserves DEX float32 rounding', () => {
  // Surface 490x980: float32 scale = 2.0416667461395264
  const geom490 = rop2DisplayGeometry(490, 980);
  const rect490 = { left: 0, top: 0, width: 490, height: 980 };

  // Double precision ((404.25) * 240) / 490 gives 198.0 (enters SKIP).
  // Native DEX float32 gives 197 (outside SKIP softkey x >= 198; dialogue advances with OK).
  const pt1 = rop2DisplayPoint({ clientX: 404.25, clientY: 878 }, geom490, rect490);
  assert.deepEqual(pt1, { x: 197, y: 390 });

  // Surface 393x852: touch at y=725.6625 gives y=382 (outside y >= 383)
  const geom393 = rop2DisplayGeometry(393, 852);
  const rect393 = { left: 0, top: 0, width: 393, height: 852 };
  const pt2 = rop2DisplayPoint({ clientX: 330, clientY: 725.6625 }, geom393, rect393);
  assert.deepEqual(pt2, { x: 201, y: 382 });
});

test('S22-02: eventLogicalPoint consults rop2DisplayPoint on pack 2', () => {
  const geom490 = rop2DisplayGeometry(490, 980);
  const rect490 = { left: 0, top: 0, width: 490, height: 980 };

  const canvas = {
    getBoundingClientRect: () => rect490,
    rop2DisplayPoint: (ev) => rop2DisplayPoint(ev, geom490, rect490),
  };

  const context = vm.createContext({
    GAME_PACK: { id: 2 },
    canvas,
  });
  loadFunctions(context, ['eventLogicalPoint']);

  const pt = context.eventLogicalPoint({ clientX: 404.25, clientY: 878, type: 'pointerdown' });
  assert.deepEqual(pt, { x: 197, y: 390 });
});

test('S22-02: base fails - double precision floor maps 404.25 on 490 to 198 instead of native 197', () => {
  // At base, pack-2 fallback in eventLogicalPoint was:
  // Math.floor(((event.clientX - rect.left) / rect.width) * 240)
  const doubleX = Math.floor((404.25 / 490) * 240);
  assert.equal(doubleX, 198, 'base double-precision mapping yielded 198');

  // Native float32 projection yields 197
  const geom = rop2DisplayGeometry(490, 980);
  const nativePt = rop2DisplayPoint({ clientX: 404.25, clientY: 878 }, geom, { left: 0, top: 0, width: 490, height: 980 });
  assert.equal(nativePt.x, 197, 'native float32 yields 197');
});
