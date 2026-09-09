/** Pack-4 native-parity pins - the frame state machines (title / menu / ...): scripted
 *  sessions of the SHIPPED frames under Unicorn (tools/rop-audit/rop4-ui-frames-cpu.py ->
 *  tests/fixtures/rop4-parity-ui/frames-<scenario>.json) replayed frame by frame against
 *  src/ui/rop4/framehost.js + frames/*.js: normalized draw list, platform requests
 *  (ChangeFrame / SoundMgr / exit) and the UI component state of every native frame. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeHost, replayScenario } from './helpers/rop4-ui-host.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 900), want: JSON.stringify(b.want).slice(0, 300) }));
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `frames-${n}.json`), 'utf8'));

test('title_flow: boot logo -> splash -> touch to start -> MenuFrame request, frame by frame', () => {
  const doc = load('title_flow');
  const host = makeHost();
  assert.equal(doc.frameMs, Math.trunc(1000 / host.fps), 'the guest title trace uses the applied fresh-profile period');
  const bad = replayScenario(doc, host, { checkUi: true });
  assert.deepEqual(report(bad), []);
});

const reportX = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 900), want: JSON.stringify(b.want).slice(0, 300) }));

for (let j = 0; j < 7; j += 1) {
  test(`menu_row${j}: tap menu row ${j} -> SelectMenu request, frame by frame`, () => {
    const bad = replayScenario(load(`menu_row${j}`), makeHost());
    assert.deepEqual(report(bad), []);
  });
}

for (const [name, what] of [
  ['menu_quit_no', 'CANCEL key opens the quit popup, "No" closes it'],
  ['menu_quit_yes', 'CANCEL key opens the quit popup, "Yes" exits'],
  ['menu_quit_dragoff', 'popup button press / drag off / drag back / release'],
  ['menu_cg_popup', 'row 1 without CG data opens the one-button popup'],
  ['menu_cg_popup_key', 'CANCEL while the CG popup is open is ignored'],
  ['menu_drag_out', 'press a row, drag off, release elsewhere'],
  ['menu_drag_to_row', 'press row 0, drag to row 1, release on row 1'],
  ['menu_tap_empty', 'a tap on no component leaves the touch latches set'],
  ['menu_nobgm', 'menu entered with the BGM not looping'],
  ['menu_episode3', 'episode button 3'],
  ['menu_episode4', 'episode button 4'],
  ['menu_episode_press_only', 'episode button pressed then dragged away'],
]) {
  test(`${name}: ${what}`, () => {
    const bad = replayScenario(load(name), makeHost());
    assert.deepEqual(report(bad), []);
  });
}

// GameStart (frame 10, scene 13): scenarios over constructed native GameData / device-store states
// (tools/rop-audit/rop4-ui-frames-cpu.py `gs_*`; the fixture meta carries the GameData / FileSystem snapshot the host.game / host.fs
// doubles replay and every mutation is compared as a logged request).
const GS = [
  ['gs_idle', 'slide-in, panel shown, fresh device'],
  ['gs_row0', 'new game row: slide-out then ChangeFrame(2, 11)'],
  ['gs_row1', 'continue row: slide-out then ChangeFrame(2, 12)'],
  ['gs_row2', 'extra row disabled (keyword 0x2d off): the tap only re-greys it'],
  ['gs_row2_extra', 'extra row enabled: SetMissionSwitch(11, 1) then ChangeFrame(2, 26)'],
  ['gs_row3', 'delete-data row opens the popup'],
  ['gs_back9', 'back button: slide-out then ChangeFrame(1, 0)'],
  ['gs_del_no', 'delete popup, "no"'],
  ['gs_del_close', 'delete popup, close'],
  ['gs_del_yes', 'delete popup, "yes" on a profile: marks go to "seen", every save file is wiped'],
  ['gs_del_yes_fresh', 'delete popup, "yes" on a fresh device'],
  ['gs_del_drag', 'popup buttons pressed / dragged off / released'],
  ['gs_del_other', 'a release on another component while the popup is open'],
  ['gs_drag_row', 'press a row, drag off, release elsewhere'],
  ['gs_drag_to_row', 'press row 0, drag to row 1, release on row 1'],
  ['gs_press0', 'row 0 pressed art'], ['gs_press0_extra', 'row 0 pressed art, extra row enabled'],
  ['gs_press1', 'row 1 pressed art'], ['gs_press1_extra', 'row 1 pressed art, extra row enabled'],
  ['gs_press2', 'row 2 pressed art (greyed)'], ['gs_press2_extra', 'row 2 pressed art, extra row enabled'],
  ['gs_press3', 'row 3 pressed art'], ['gs_press3_extra', 'row 3 pressed art, extra row enabled'],
  ['gs_press_back', 'back button pressed then dragged off'],
  ['gs_profile_idle', 'a profile on the device: completion bar, percent, sign'],
  ['gs_profile_noextra', 'a profile without the extra keyword'],
  ['gs_profile_row1', 'a profile: continue'],
  ['gs_profile_row2', 'a profile: extra row'],
  ['gs_noslide_row0', 'option byte 0: new game requests the frame at once'],
  ['gs_noslide_row1', 'option byte 0: continue'],
  ['gs_noslide_row2', 'option byte 0: extra row'],
  ['gs_noslide_row3', 'option byte 0: delete data'],
  ['gs_noslide_back9', 'option byte 0: back'],
  ['gs_noslide_idle', 'option byte 0: no slide-in'],
  ['gs_noslide_noextra_row2', 'option byte 0: extra row disabled'],
];
for (const [name, what] of GS) {
  test(`${name}: ${what}`, () => {
    const doc = load(name);
    const bad = replayScenario(doc, makeHost({ meta: doc.meta }));
    assert.deepEqual(report(bad), []);
  });
}

// NewLoad (frames 11 / 12, scene 14 "14_NEW_LOAD"): new-game / continue slot pickers over constructed native GameData / device-store
// states (tools/rop-audit/rop4-ui-frames-cpu.py `nl_*`): slot rows, locked rows (store keywords), overwrite popup, back / menu.
const NL = [
  ['nl_idle_fresh', 'new-game mode, fresh device'],
  ['nl_idle_fresh_cont', 'continue mode, fresh device'],
  ['nl_idle_bought', 'new-game mode, slot-1 purchase flag'],
  ['nl_idle_slots', 'continue mode, three saved slots'],
  ['nl_idle_slot1', 'new-game mode, slot 1 occupied'],
  ['nl_new_slot0', 'new game: slot 0 -> ChangeFrame'],
  ['nl_new_slot1_locked', 'new game: slot 1 locked'],
  ['nl_new_slot2_locked', 'new game: slot 2 locked'],
  ['nl_new_slot1_bought', 'new game: slot 1 bought'],
  ['nl_new_slot2_bought', 'new game: slot 2 bought'],
  ['nl_new_occupied_no', 'overwrite popup, "no"'],
  ['nl_new_occupied_close', 'overwrite popup, close'],
  ['nl_new_occupied_yes', 'overwrite popup, "yes"'],
  ['nl_new_occupied_rows_blocked', 'rows / back ignored while the popup is open'],
  ['nl_popup_press', 'popup buttons pressed / dragged off / released'],
  ['nl_cont_slot0', 'continue: slot 0'], ['nl_cont_slot1', 'continue: slot 1'], ['nl_cont_slot2', 'continue: slot 2'],
  ['nl_cont_empty', 'continue: empty slot'], ['nl_cont_locked', 'continue: locked slot'],
  ['nl_back', 'back button'], ['nl_back_cont', 'back button in continue mode'], ['nl_back_menu', 'menu button'],
  ['nl_hidden_yes', 'hidden popup "yes" zone'], ['nl_hidden_no', 'hidden popup "no" zone'], ['nl_hidden_close', 'hidden popup close zone'],
  ['nl_press_row', 'row press / drag / release'], ['nl_press_back', 'back / menu press / drag / release'],
  ['nl_noslide_new', 'option byte 0: new game'], ['nl_noslide_idle', 'option byte 0: idle'],
];
for (const [name, what] of NL) {
  test(`${name}: ${what}`, () => {
    const doc = load(name);
    const bad = replayScenario(doc, makeHost({ meta: doc.meta }));
    assert.deepEqual(report(bad), []);
  });
}
