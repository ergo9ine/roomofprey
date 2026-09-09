/** The draw-list painter (src/ui/rop4/oppaint.js) draws a SINGLE image (GrpMgr::LoadGbm: SDKImage::initFromGlobalResource, recorded by the oracle
 *  and the frames as `child: null`) from child 0 of its container - the same pixels as an explicit child 0 - instead of failing on the missing
 *  child (the CharMenu portrait, the Keyword gauge, the ProfileBase portraits, the CollectDetail pictures are all single images). */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createOpPainter } from '../src/ui/rop4/oppaint.js';
import { nodeAssets } from './helpers/rop4-ui-assets.js';

const op = (child) => ({ op: 'region', rec: 'df2185_0', child, sx: 0, sy: 0, w: 4, h: 4, t: 0, x: 10, y: 10, anchor: 9, alpha: 0xff, mode: 0 });

test('child: null paints child 0 of the container', () => {
  const assets = nodeAssets();
  const a = createOpPainter({ assets });
  const b = createOpPainter({ assets });
  a.paintOps([op(null)]);
  b.paintOps([op(0)]);
  assert.deepEqual(Array.from(a.fb.data), Array.from(b.fb.data));
  assert.ok(a.fb.data.some((v) => v !== 0), 'the gauge head image has visible pixels');
});

test('an undefined child is a single image as well; a real child index is untouched', () => {
  const assets = nodeAssets();
  const a = createOpPainter({ assets });
  const b = createOpPainter({ assets });
  a.paintOps([op(undefined)]);
  b.paintOps([op(0)]);
  assert.deepEqual(Array.from(a.fb.data), Array.from(b.fb.data));
});
