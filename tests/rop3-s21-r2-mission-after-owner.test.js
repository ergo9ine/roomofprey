/** [P3-S21-02] A script-earned mission toast steps AFTER the owner Render.
 *
 *  Native: MainFrame_Render @0x6e654 loads nBASE_Render and calls it at
 *  @0x6e664-@0x6e66c; only after it returns does @0x6e670 pop and
 *  @0x6e674 tail-call MissionData_drawPop @0x349e0. GameData_setMissionSwitch
 *  @0x4eda4 queues a new mission synchronously (MissionData_pushData via
 *  @0x4edd4) while the owner (EventMgr_Render) is still executing, and
 *  MissionData_drawPop @0x349e4/0x34a58 pops and paints it in that same
 *  Render. So the toast is drawn over the FINISHED owner frame of the award
 *  frame, never beside the owner's still-pending async paint.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/rop3MissionPopSlice of
 *  src/app.js over the real scene-82 session and its shipped function 34
 *  (op101 mission 10), with the frame's room paint held open.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceHost, driveSession } from './helpers/rop3-s21-r2-host.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop } from '../src/game/rop3/saves3.js';
import { describeRoP3MissionPopDraw } from '../src/render/rop3/missionpop.js';

test('S21-02: the mission toast is stepped after the award frame owner paint completed', async () => {
  const events = [];
  let release = null;
  let gate = null;
  const armGate = () => { gate = new Promise((resolve) => { release = resolve; }); return gate; };
  const h = await sliceHost({
    scene: 82,
    ctxExtra: {
      rop3MissionPop: createRoP3MissionPop(),
      pushRoP3MissionPop,
      stepRoP3MissionPop,
      describeRoP3MissionPopDraw,
      rop3MissionPopBusy: false,
      rop3MissionPopShown: false,
      rop3WaitOverlayPop: null,
      rop3MissionPopOps: null,
      renderer: { ctx: {} },
      rop3HostArt: {},
      getMissionTitle: 0,
      rop3ShellCatalog: () => '',
      rop3ShellText: () => '',
      paintRoP3MissionPop: (ctx, ops) => { events.push('pop'); return { ops: ops.length }; },
      rop3PaintMissionPopOps: () => { events.push('pop'); },
      rop3RenderRoomWithBand: async () => {
        events.push('room-start');
        if (gate) await gate;
        events.push('room-end');
      },
    },
    extraFunctions: ['rop3MissionPopSlice', 'rop3MissionPopDrain', 'rop3MissionPopPaint', 'rop3PaintMissionPopupOverlay'],
  });
  const s = h.s;
  driveSession(s, (x) => x.wait === null && x.funcQueue.length === 0);
  const map = s.mapsById.get(82);
  s.funcQueue.push({ id: 34, pc: 0, instructions: s.decodeFunction(map, 34) });

  let ts = 1000;
  let awarded = null;
  for (let i = 0; i < 60 && awarded === null; i += 1) {
    ts += 50;
    events.length = 0;
    gate = null;
    armGate();
    await h.pump(ts);
    const pending = events.join('|');
    assert.ok(!/pop/.test(pending), `the toast must not paint while the owner paint is pending: ${pending}`);
    release();
    gate = null;
    for (let n = 0; n < 8; n += 1) await new Promise(setImmediate);
    if (s.wait === 'yield' || s.wait === 'delay') {
      if (events.includes('pop') || h.c.canvas.dataset.rop3MissionPop !== 'idle') {
        awarded = { frame: i, events: events.join('|') };
      }
    }
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue();
    else if (s.wait === 'popup' && s.popup !== null) s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
  }
  assert.ok(awarded, 'the shipped scene-82 function 34 awards a mission');
  // drawPop @0x349e0 runs after the owner Render returned: the toast ops come
  // after the award frame's room paint completed.
  assert.match(awarded.events, /room-start\|room-end\|pop/,
    `toast order on the award frame: ${awarded.events}`);
  // And it is still the SAME frame: the toast's first panel was painted (the
  // mission step and its paint happen before the next scheduled timer).
  assert.match(awarded.events, /pop/, 'the award frame presents the first toast panel');
});
