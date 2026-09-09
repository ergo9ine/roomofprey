/** S06-07 — the Android sound-options rows use uniform CY-12+22*i pitch in onoff mode.
 *
 *  MainFrame_Initialize @0x6e680 sets _isSndVolOnOffMode to 1.
 *  OptSndMenu_Render @0x5810c: 0x58304..0x58330 tests _isSndVolOnOffMode and
 *  places row i at CY-12+22*i when 1. The gapped ladder (CY+0x26, CY+0x3c)
 *  belongs only to the unused slider mode (onoff=0) and the speed page.
 *  In game (dy=0), labels sit at Y=188/210/232; out of game (dy=-12) at 176/198/220.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3OptState, describeRoP3OptSub, ROP3_OPT_TEXT } from '../src/render/rop3/optmenu.js';

const LCD = { CX: 120, CY: 200, W: 240, H: 400 };
const text = (id) => `T:${id}`;

function soundRows(inGame, onoff = 1) {
  const st = createRoP3OptState({ inGame, onoff });
  st.page = 'snd';
  return describeRoP3OptSub({ st, paperMot: 0x0e, maxFrame: () => 3, lcd: LCD, text });
}

test('S06-07: Android sound labels and checkboxes use uniform CY-12+22*i pitch in onoff mode', () => {
  for (const [inGame, expected] of [[true, [188, 210, 232]], [false, [176, 198, 220]]]) {
    const draws = soundRows(inGame, 1);
    const ids = [ROP3_OPT_TEXT.snd.rows, ROP3_OPT_TEXT.snd.rows + 1, ROP3_OPT_TEXT.snd.rows + 2];
    const labels = ids.map((id) => draws.find((d) => d.kind === 'hftext' && d.text === `T:${id}`));
    assert.deepEqual(labels.map((d) => d.y), expected, `sound labels inGame=${inGame} onoff=1`);
    // the checkboxes and cursor ride the same row origins (y-3 / y-6)
    const borders = draws.filter((d) => d.kind === 'border').map((d) => d.y);
    assert.deepEqual(borders, expected.map((y) => y - 3), `checkbox rows inGame=${inGame}`);
    const cursor = draws.find((d) => d.kind === 'sprite' && d.slot === 0);
    assert.equal(cursor.y, expected[0] - 6, `row cursor inGame=${inGame}`);
  }
});

test('S06-07: unused volume slider branch (onoff=0) retains the gapped ladder', () => {
  for (const [inGame, expected] of [[true, [188, 238, 260]], [false, [176, 226, 248]]]) {
    const draws = soundRows(inGame, 0);
    const ids = [ROP3_OPT_TEXT.snd.rows, ROP3_OPT_TEXT.snd.rows + 1, ROP3_OPT_TEXT.snd.rows + 2];
    const labels = ids.map((id) => draws.find((d) => d.kind === 'hftext' && d.text === `T:${id}`));
    assert.deepEqual(labels.map((d) => d.y), expected, `sound labels inGame=${inGame} onoff=0`);
  }
});

test('the speed page keeps the gapped ladder', () => {
  for (const [inGame, expected] of [[true, [188, 238, 260]], [false, [176, 226, 248]]]) {
    const st = createRoP3OptState({ inGame });
    st.page = 'spd';
    const draws = describeRoP3OptSub({ st, paperMot: 0x0e, maxFrame: () => 3, lcd: LCD, text });
    const ids = [ROP3_OPT_TEXT.spd.rows, ROP3_OPT_TEXT.spd.rows + 1, ROP3_OPT_TEXT.spd.rows + 2];
    const labels = ids.map((id) => draws.find((d) => d.kind === 'hftext' && d.text === `T:${id}`));
    assert.deepEqual(labels.map((d) => d.y), expected, `speed labels inGame=${inGame}`);
  }
});
