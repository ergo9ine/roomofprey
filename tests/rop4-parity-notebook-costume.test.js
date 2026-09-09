/** Pack-4 native-parity pins - the costume pages (CostumePageBase 16, CostumePageList 17, CostumePageIndividually 18): scripted
 *  sessions of the SHIPPED frames under Unicorn (tools/rop-audit/rop4-notebook-c-cpu.py -> tests/fixtures/rop4-parity-notebook-c/
 *  frames-*.json) replayed frame by frame against src/ui/rop4/frames/costume.js through the frame host: normalized draw list,
 *  platform requests and the UI component state of every frame. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesC, replayC, reportBad } from './helpers/rop4-notebook-c-host.js';

for (const prefix of ['cl_', 'ci_', 'cb_', 'cp_', 'cg_']) {
  for (const doc of fixturesC(prefix)) {
    test(`${doc.scenario}: native frames replayed frame by frame`, () => {
      if (doc.meta?.connTime) assert.equal(doc.frameMs, Math.trunc(1000 / 30), 'ms-driven traces use the native fresh-profile period');
      assert.deepEqual(reportBad(replayC(doc)), []);
    });
  }
}
