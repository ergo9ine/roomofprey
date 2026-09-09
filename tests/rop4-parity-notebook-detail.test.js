/** Pack-4 native-parity pins - the CollectDetail frame (2,6) (keyword / profile / ending / mission callers): scripted sessions of the SHIPPED frames under Unicorn
 *  (tools/rop-audit/rop4-notebook-a-cpu.py -> tests/fixtures/rop4-parity-notebook-a/frames-cd_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/collectdetail.js through the frame host: normalized draw list, platform / GameData requests and the UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesA, replayA, reportBad } from './helpers/rop4-notebook-a-host.js';

const docs = fixturesA('cd_');
assert.ok(docs.length > 0, 'no frames-cd_*.json fixtures: run tools/rop-audit/rop4-notebook-a-cpu.py');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayA(doc)), []);
  });
}
