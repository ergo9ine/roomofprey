/** S21-14 / S21-16 — title and main-menu frames draw before advancing.
 *
 * NATIVE Title_Render @0x3863c:
 *   0x386cc bl SP_drawSprite            (draws the current signed cell)
 *   0x386d4 strb r0,[r6,#0x40]          (stores the cell the draw returned)
 *   0x38718 tst r3,#1 / 0x3871c bne     (only even MainFrame counters)
 *   0x38730 add r0,r0,#1 / strb         (advance after the draw)
 *   0x38754-0x38764 signed max compare  (intro 19 -> changeSprMot(1) @0x387f4)
 * Frames 1..6 therefore present intro cells 0,0,1,1,2,2 and frame 40 still
 * presents intro cell 19 before the idle handoff is committed.
 *
 * NATIVE MenuFrame_Process @0x611b4 increments the selected-row countdown and
 * starts pulse motion 2 at 30 (@0x611c0-0x611e4). MenuFrame_Render @0x63eec
 * draws each row's current cell, @0x63ef0 stores drawn+1, and on the last
 * pulse cell @0x63f80-0x63f9c switches to static motion 1 and zeroes the
 * countdown in that same render. Pulses therefore start on frames 30,65,100.
 *
 * The test drives the production title/menu adapter (tick -> plan); plan()
 * is the exact per-frame draw description the painter consumes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';

function menuAdapter() {
  const a = createRoP2TitleAdapter({});
  a.mount();
  assert.equal(a.status().phase, 'title');
  a.handlePointer(120, 200); // Title_KeyPressed: intro -> idle
  a.handlePointer(120, 200); // idle -> exit
  a.handlePointer(120, 200); // exit -> stages LoadFrame_setLoadWhat(5)
  a.tick(50); // LoadFrame_Process(5) -> MenuFrame_OnMsgOpen + 1st MenuFrame_Render
  assert.equal(a.status().phase, 'menu');
  return a;
}

test('S21-14 title presents the pre-increment cell and the intro/exit handoff one frame late', () => {
  const a = createRoP2TitleAdapter({});
  a.mount();
  const cells = [];
  for (let i = 0; i < 6; i += 1) { a.tick(50); cells.push(a.plan().cell); }
  assert.deepEqual(cells, [0, 0, 1, 1, 2, 2], 'Title_Render draws, then increments on even MainFrame counters');
  // Advance to the intro overrun frame (40): the draw still presents cell 19.
  for (let i = 6; i < 40; i += 1) a.tick(50);
  const frame40 = a.plan();
  assert.equal(frame40.mot, 0, 'frame 40 still presents the intro motion');
  assert.equal(frame40.cell, 19, 'the last intro cell is drawn before changeSprMot(1) @0x387f4');
  a.tick(50);
  const frame41 = a.plan();
  assert.equal(frame41.mot, 1, 'frame 41 presents idle motion 1');
  assert.equal(frame41.cell, 0, 'first idle cell is 0');
});

test('S21-16 the main-menu pulse countdown restarts on the frame that paints cell 5', () => {
  const a = menuAdapter();
  const starts = [];
  for (let frame = 1; frame <= 120; frame += 1) {
    a.tick(50);
    const plan = a.plan();
    const row0 = plan.draws.find((d) => d.sprite === 'MAIN');
    if (row0.action % 4 === 2 && row0.cell === 0) starts.push(frame);
  }
  assert.deepEqual(starts, [30, 65, 100], 'pulses start on 30, 65, 100 (30-frame countdown from the cell-5 render)');
});

test('S21-16 an inert key or tap mid-pulse keeps the drawn cell (MenuFrame_KeyPressed @0x63980)', () => {
  const a = menuAdapter();
  // Frame 35 paints the last pulse cell (action 2 cell 5); the live Process
  // state has already switched back to static action 1 cell 0 for frame 36.
  for (let frame = 1; frame <= 35; frame += 1) a.tick(50);
  const row0 = (plan) => plan.draws.find((d) => d.sprite === 'MAIN');
  let drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [2, 5], 'frame 35 paints the pulse cell 5');
  // '#' is not one of the native codes MenuFrame_KeyPressed acts on (only
  // -1/-2/-5/'2'/'5'/'8'); it must leave the current draw untouched.
  assert.equal(a.handleKey('#'), 'none');
  drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [2, 5], 'the inert key does not cut the last pulse cell');
  // A tap in empty screen space is likewise inert.
  assert.equal(a.handlePointer(0, 0), 'none');
  drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [2, 5], 'the inert tap keeps the snapshot too');
  // One real frame later the Process-side transition is presented.
  a.tick(50);
  drawn = row0(a.plan());
  assert.deepEqual([drawn.action, drawn.cell], [1, 0], 'the next frame paints the static state');
});
