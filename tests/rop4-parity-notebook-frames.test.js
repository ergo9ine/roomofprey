/** Pack-4 native-parity pins - the collection / notebook frames (CharMenu, ProfileBase, CollectDetail, Keyword, ColEnd, Mission,
 *  Timeline, MiniMap, the costume pages): scripted sessions of the SHIPPED frames under Unicorn (tools/rop-audit/rop4-notebook-cpu.py
 *  -> tests/fixtures/rop4-parity-notebook/frames-<scenario>.json) replayed frame by frame against src/ui/rop4/frames/*.js through the
 *  frame host: normalized draw list, platform requests (ChangeFrame / PlaySound / ...) and the UI component state of every frame. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { replayScenario } from './helpers/rop4-ui-host.js';
import { makeNbHost } from './helpers/rop4-notebook-host.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 700), want: JSON.stringify(b.want).slice(0, 300) }));

const names = fs.existsSync(FIX) ? fs.readdirSync(FIX).filter((f) => /^frames-.*\.json$/.test(f)).sort() : [];
assert.ok(names.length > 0, 'no frames-*.json fixtures: run tools/rop-audit/rop4-notebook-cpu.py');

for (const f of names) {
  const doc = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    const bad = replayScenario(doc, makeNbHost(doc.meta), { checkUi: true });
    assert.deepEqual(report(bad), []);
  });
}
