/** Pack-4 native-parity pins - the ProfileBase frame (2,5): scripted sessions of the SHIPPED frames under Unicorn
 *  (tools/rop-audit/rop4-notebook-a-cpu.py -> tests/fixtures/rop4-parity-notebook-a/frames-pf_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/profilebase.js through the frame host: normalized draw list, platform / GameData requests and the UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesA, replayA, reportBad } from './helpers/rop4-notebook-a-host.js';

const docs = fixturesA('pf_');
assert.ok(docs.length > 0, 'no frames-pf_*.json fixtures: run tools/rop-audit/rop4-notebook-a-cpu.py');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayA(doc)), []);
  });
}
