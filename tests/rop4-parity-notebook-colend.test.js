/** Pack-4 native-parity pins - ColEnd (frame 8): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `ce_*` -> tests/fixtures/rop4-parity-notebook-b/frames-ce_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/colend.js: draw list, requests (ChangeFrame / PlaySound) and UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesB, replayB, reportBad } from './helpers/rop4-notebook-b-host.js';

const docs = fixturesB('ce_');
assert.ok(docs.length > 0, 'no frames-ce_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "ce_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}
