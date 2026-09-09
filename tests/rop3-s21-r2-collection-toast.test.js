/** [P3-S21-05] The global mission toast is drawn over the out-of-game collection owner.
 *
 *  Native: MainFrame_Render @0x6e654 has no _bInGame gate — after the active
 *  element's Render returns (@0x6e664-@0x6e66c) it unconditionally tail-calls
 *  MissionData_drawPop @0x6e674 (@0x6e670). CollMain_Proc @0x8da30 runs in the
 *  out-of-game collection owner and awards mission 16/17/18 with
 *  GameData_setMissionSwitch (@0x8db1c-@0x8db24 / @0x8dbb8 / @0x8db70), whose
 *  @0x4edd4 push queues the toast; MissionData_drawPop @0x34a58/0x34afc draws
 *  its first panel at (249,8), alpha 50, over the collection screen.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/rop3MissionPopSlice of
 *  src/app.js over the real out-of-game session; the collection owner is
 *  painted with a held promise and the real setter awards the mission.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceHost } from './helpers/rop3-s21-r2-host.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop, setMissionSwitchRoP3 } from '../src/game/rop3/saves3.js';
import { describeRoP3MissionPopDraw } from '../src/render/rop3/missionpop.js';

test('S21-05: a collection-screen mission toast is painted over the owner in the award frame', async () => {
  const events = [];
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = await sliceHost({
    scene: 0,
    ctxExtra: {
      rop3GameStarted: false,
      rop3Shell: { menu: null, leaf: null, front: null, collection: { view: 'CharMenu' }, titleLeaf: null },
      rop3CollectionSlice: async () => {
        events.push('owner-start');
        await gate;
        setMissionSwitchRoP3(h.s.game, 16, 1); // CollMain_Proc completed-profile award
        events.push('owner-end');
      },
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
      paintRoP3MissionPop: (ctx, ops) => { events.push(`pop:${ops.length}`); return { ops: ops.length }; },
      rop3PaintMissionPopOps: (ops) => { events.push(`pop:${ops.length}`); },
    },
    extraFunctions: ['rop3MissionPopSlice', 'rop3MissionPopDrain', 'rop3MissionPopPaint', 'rop3PaintMissionPopupOverlay'],
  });
  const h2 = h;
  const pumping = h2.pump(1050);
  await new Promise(setImmediate);
  assert.ok(!events.some((e) => e.startsWith('pop:')), `no toast before the collection owner paints: ${events}`);
  release();
  await pumping;
  const ordered = events.filter((e) => e === 'owner-start' || e === 'owner-end' || e.startsWith('pop:'));
  assert.equal(ordered[0], 'owner-start');
  assert.equal(ordered[1], 'owner-end');
  assert.match(ordered[2] ?? '', /^pop:[1-9]/, `MainFrame_Render order (owner Render, then drawPop): ${events}`);
  assert.notEqual(h2.c.canvas.dataset.rop3MissionPop, 'idle',
    'the toast advances in the award frame (it is not consumed invisibly)');
});
