/** Pack-4 native-parity pins - Mission (frame 9): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `ms_*` -> tests/fixtures/rop4-parity-notebook-b/frames-ms_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/mission.js: draw list, requests (ChangeFrame / PlaySound) and UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesB, replayB, reportBad } from './helpers/rop4-notebook-b-host.js';

const docs = fixturesB('ms_');
assert.ok(docs.length > 0, 'no frames-ms_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "ms_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}
