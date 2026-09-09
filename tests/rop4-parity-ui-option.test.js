/** Pack-4 native-parity pins - the Option frame (frame 27, scene 15): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-ui-frames-cpu.py `opt_*` -> tests/fixtures/rop4-parity-ui/frames-opt_*.json) replayed frame by frame
 *  against src/ui/rop4/frames/option.js: normalized draw list, platform requests and the UI component state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeHost, replayScenario } from './helpers/rop4-ui-host.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 700), want: JSON.stringify(b.want).slice(0, 300) }));
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `frames-${n}.json`), 'utf8'));

const OPT = [
  ['idle', 'slide-in, main list'], ['noslide_idle', 'option byte 10 = 0: no slide-in'],
  ['back_main', 'back on the main list: slide-out, ReturnFrame'], ['noslide_back_main', 'back on the main list without the slide'],
  ['close_main', 'close button on the main list'], ['noslide_close_main', 'close button without the slide'],
  ['rows', 'list rows: first tap selects (title + description), taps on the data-save button'],
  ['sound', 'sound page: BGM / SFX checks, volume steps (dead level byte), press / drag, back saves'],
  ['vibration', 'vibration page'], ['graphic', 'graphic page: breathing / particle / map checks'],
  ['screen', 'screen-flip page'], ['speed', 'speed page: slower / faster wrap, text scroll, menu effect'],
  ['apply_yes', 'close inside a page opens the apply popup, "yes" saves and leaves'],
  ['apply_no', 'apply popup, "no": the stored LCD value comes back'],
  ['apply_flip_no', 'apply popup "no" with a stored screen flip'],
  ['popup_rows_blocked', 'rows and buttons ignore taps while the popup is open; popup press / drag / release'],
  ['dsp_ok_no', 'data-save button: DSPMenu info popup, OK, confirm popup, "no" (the server flow ends offline)'],
  ['dsp_press_ok', 'data-save button: popup OK press / drag off / release, then OK'],
  ['update_ok_no', 'update row: info popup, OK, confirm popup, "no"'],
  ['update_yes', 'update row: confirm "yes" starts the patch connection, the server answers with a failure'],
  ['patch_32', 'patch result 0x32'], ['patch_33', 'patch result 0x33'], ['patch_0', 'patch result 0'],
  ['patch_65', 'patch result 0x65'], ['patch_6b', 'patch result 0x6b'], ['patch_66', 'patch result 0x66'], ['patch_7', 'patch result 7 (no arm)'],
  ['pressed_art', 'press / drag off / release on back, a row and close'],
  ['ingame_idle', 'opened from a running game: 5-row list, BGM stopped'], ['ingame_close', 'in-game close with the slide'],
  ['ingame_noslide_close', 'in-game close without the slide'], ['ingame_apply', 'in-game apply popup, "yes"'],
  ['stored_opts', 'stored option record with non-default bytes'],
];
for (const [name, what] of OPT) {
  test(`opt_${name}: ${what}`, () => {
    const doc = load(`opt_${name}`);
    const bad = replayScenario(doc, makeHost({ meta: doc.meta }));
    assert.deepEqual(report(bad), []);
  });
}
