/** Pack-4 native-parity pins - MiniMap (frame 15): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `mm_*` -> tests/fixtures/rop4-parity-notebook-b/frames-mm_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/minimap.js: draw list, requests (ChangeFrame / PlaySound / SetMiniMapSwitch / SetMissionSwitch) and UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesB, replayB, reportBad } from './helpers/rop4-notebook-b-host.js';

const docs = fixturesB('mm_');
assert.ok(docs.length > 0, 'no frames-mm_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "mm_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}
