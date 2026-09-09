// S12-R7-03 review pin: the connector test's header used to claim an
// ORIGINAL-BUG faithful bit-27 reproduction. The approved remap (ROP1-B40)
// is already what GameSession opcode 57 does, and the connector test body
// already expects bit 25. This file fails while that header still says
// the opposite.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(
  new URL('./rop1-s12-r7-unmapped-minimap-connector.test.js', import.meta.url),
  'utf8',
);
const header = source.split(/\r?\n/).slice(0, 8).join('\n');

test('ROP1-B40 (S12-R7-03) connector test header describes the approved bit 25 remap', () => {
  assert.match(header, /Approved ROP1-B40 \(S12-R7-03\)/);
  assert.match(header, /connector bit 25/);
  assert.doesNotMatch(header, /ORIGINAL-BUG/);
  assert.doesNotMatch(header, /no parity change/);
  assert.doesNotMatch(header, /faithful reproduction/);
  assert.doesNotMatch(header, /writes bit27 exactly/);
  assert.doesNotMatch(header, /draw list is unchanged/);
});
