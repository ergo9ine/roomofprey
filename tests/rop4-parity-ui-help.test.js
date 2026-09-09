/** Pack-4 native-parity pins - the Help frame (frame 25, scene 21): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-ui-frames-cpu.py `help_*` -> tests/fixtures/rop4-parity-ui/frames-help_*.json) replayed frame by
 *  frame against src/ui/rop4/frames/help.js: normalized draw list, platform requests and the UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeHost, replayScenario } from './helpers/rop4-ui-host.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 900), want: JSON.stringify(b.want).slice(0, 300) }));
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `frames-${n}.json`), 'utf8'));

const HELP = [
  ['idle', 'slide-in, entry 1 shown'], ['back', 'back button: slide-out then ReturnFrame'], ['close', 'close button'],
  ['items', 'the five entry buttons of page 1'], ['pages_fwd', 'next page x6 (wraps past the last page)'],
  ['pages_back', 'previous page x6 (wraps before the first page)'],
  ['noslide_idle', 'option byte 0: no slide-in'], ['noslide_back', 'option byte 0: back returns at once'],
  ['noslide_close', 'option byte 0: close'], ['noslide_items', 'option byte 0: entries'], ['noslide_pages_fwd', 'option byte 0: next page'],
  ['noslide_pages_back', 'option byte 0: previous page'],
  ['last_entry', 'the last entry shows its picture'], ['press_drag', 'press / drag off / release on back, next, an entry and close'],
  ['buttons56', 'comps 4 / 5 / 6'], ['in_slide', 'back and close during the slide-in'], ['taps_empty', 'taps outside every button'],
];
for (const [name, what] of HELP) {
  test(`help_${name}: ${what}`, () => {
    const doc = load(`help_${name}`);
    const bad = replayScenario(doc, makeHost({ meta: doc.meta }));
    assert.deepEqual(report(bad), []);
  });
}
