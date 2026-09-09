/** Pack-4 native-parity pins - the Keyword frame (5,7): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-a-cpu.py -> tests/fixtures/rop4-parity-notebook-a/frames-kw_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/keyword.js through the frame host: normalized draw list, platform / GameData requests and the UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesA, replayA, reportBad } from './helpers/rop4-notebook-a-host.js';

const docs = fixturesA('kw_');
assert.ok(docs.length > 0, 'no frames-kw_*.json fixtures: run tools/rop-audit/rop4-notebook-a-cpu.py');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayA(doc)), []);
  });
}
