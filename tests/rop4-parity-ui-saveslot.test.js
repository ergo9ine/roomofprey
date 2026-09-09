/** Pack-4 native-parity pins - the SelSaveSlotFrame (frame 28, scene 16): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-ui-frames-cpu.py `ss_*` -> tests/fixtures/rop4-parity-ui/frames-ss_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/selsaveslot.js: normalized draw list, platform requests and the UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeHost, replayScenario } from './helpers/rop4-ui-host.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 700), want: JSON.stringify(b.want).slice(0, 300) }));
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `frames-${n}.json`), 'utf8'));

const SS = [
  ['idle_fresh', 'fresh device: three free rows (slots 1 / 2 locked)'], ['idle_slots', 'three saved slots'], ['idle_bought', 'slot 2 bought, empty'],
  ['noslide_idle', 'option byte 10 = 0'],
  ['row0_empty', 'an empty slot saves at once: ChangeFrame(2, 13)'], ['row1_unbought', 'a locked row opens the store: ChangeFrame(2, 0x14)'],
  ['row2_unbought', 'a locked third row opens the store'], ['row1_bought_empty', 'a bought empty slot saves at once'],
  ['warn_yes', 'occupied slot: overwrite warning, "yes" saves'], ['warn_no', 'overwrite warning, "no"'], ['warn_close', 'overwrite warning, close'],
  ['warn_early_taps', 'taps on the warning buttons during the slide-in'], ['warn_blocked', 'rows and buttons are blocked behind the warning'],
  ['warn_press', 'warning button press / drag off / release'],
  ['back', 'comp 0xb leaves: ChangeFrame(3, 2)'], ['back3', 'comp 3 has no release arm'], ['press_rows', 'press / drag off / release on every row and button'],
  ['noslide_warn_yes', 'option byte 10 = 0: warning "yes"'], ['noslide_warn_no', 'option byte 10 = 0: warning "no"'],
];
for (const [name, what] of SS) {
  test(`ss_${name}: ${what}`, () => {
    const doc = load(`ss_${name}`);
    const bad = replayScenario(doc, makeHost({ meta: doc.meta }));
    assert.deepEqual(report(bad), []);
  });
}
