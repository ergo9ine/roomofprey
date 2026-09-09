/** S21-15 — game-over frames present the current draw before phase transitions.
 *
 * NATIVE GameFrame_drawGameOver @0x437c8 draws the state-0 sprite (0x43bb4),
 * state-1 sprite (0x43c2c) or state-2 sprite + alpha=3*counter
 * (0x43b10/0x43b38-0x43b50) first; only then @0x43a88 increments the
 * counter, @0x43a98 compares against the inclusive limits 14/10/30, and
 * @0x43c3c-0x43c48 switches to state 3 and installs QuikSave. The last fade
 * frame is alpha 90; the newly installed modal is first drawn on the next
 * frame. In an aligned odd-counter run native frames 15/26/27/57 present
 * intro cell 7 / static / fade alpha 0 / fade alpha 90, and frame 58 is the
 * first modal ('저장중') frame.
 *
 * The test drives the production host adapter (tick -> plan), which the app
 * pump paints through paintRoP2GameOverPlan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';

function fakeSpriteRecord(cellsPerAction) {
  const actions = cellsPerAction.map((n, a) => {
    const cells = [];
    for (let k = 0; k < n; k += 1) {
      cells.push({ index: k, partCount: 1, box: null, parts: [{ skip: true, image: 0, child: 0, x: 0, y: 0 }] });
    }
    return { dirCount: 1, empty: false, dirs: [{ cellCount: n, cells }] };
  });
  return {
    name: 's/FAKE', exactEof: true, header: { actionCount: actions.length, hasCollision: false }, actions,
    getCell(action, dir, cell) {
      const act = actions[action];
      if (!act || dir < 0 || dir >= act.dirCount) return null;
      const dr = act.dirs[dir];
      return cell >= 0 && cell < dr.cells.length ? dr.cells[cell] : null;
    },
  };
}

function fakeFont() {
  return {
    font: { fake: 'hnf' },
    layout: (text) => ({ pages: [{ lines: [{ text: String(text), width: 24 }] }] }),
    drawPage: () => {},
  };
}

function surface(w, h, tag) {
  return { width: w, height: h, tag, px: new Uint8ClampedArray(w * h * 4) };
}

function makeCtx() {
  const published = {};
  const ctx2d = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1,
    save() {}, restore() {}, fillRect() {}, drawImage() {}, translate() {}, scale() {},
  };
  return {
    published,
    ctx: {
      ctx: ctx2d,
      publish: (key, value) => { published[key] = value; },
      gameTickMs: 50,
      content: () => ({ textBanks: { 't/T_SYS': { entries: { 18: '콜렉션 저장중', 19: '콜렉션 저장완료' } } } }),
      assets: () => ({
        banks: { GOV: [surface(122, 162, 'gov')] },
        sprites: { GA_OV: fakeSpriteRecord([8, 1]) },
        spriteImages: { GA_OV: new Array(7).fill(0).map(() => surface(11, 14, 'glyph')) },
        font: fakeFont(),
      }),
      session: { gameoverFlushEndings() {}, gameoverResolve() {}, gameoverFinish() {} },
    },
  };
}

test('S21-15 gameover presents the pre-transition state and keeps alpha 90 on frame 57', () => {
  const { ctx } = makeCtx();
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 0 }), true);
  const frames = [];
  for (let frame = 1; frame <= 58; frame += 1) {
    adapter.tick(50);
    const plan = adapter.plan();
    const fade = plan.draws.find((d) => d.kind === 'fade');
    frames.push({ frame, phase: plan.phase, state: plan.state, counter: plan.counter, spriteCell: plan.spriteCell, alpha: fade ? fade.alphaPct : null });
  }
  const at = (n) => frames[n - 1];
  assert.deepEqual(
    { phase: at(15).phase, state: at(15).state, counter: at(15).counter, cell: at(15).spriteCell },
    { phase: 'logo-in', state: 0, counter: 14, cell: 7 },
    'frame 15 draws intro cell 7 before the state-0 limit transition',
  );
  assert.equal(at(26).phase, 'logo-static', 'frame 26 draws the state-1 still before state 2 installs');
  assert.deepEqual([at(27).phase, at(27).counter, at(27).alpha], ['fade', 0, 0], 'frame 27 is the first fade frame (alpha 0)');
  assert.deepEqual([at(56).alpha, at(57).alpha], [87, 90], 'the inclusive 30-frame fade ends at alpha 90 on frame 57');
  assert.equal(at(57).phase, 'fade', 'frame 57 still presents the fade, not the modal');
  assert.equal(at(58).phase, 'saving', 'the newly installed QuikSave modal first draws on frame 58');
});

test('S21-15 an inert key does not invalidate the drawn frame (EventMgr_KeyPressed @0x3d2cc)', () => {
  const { ctx } = makeCtx();
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 0 }), true);
  // Intro: after 15 due frames the live machine already sits in state 1, but
  // the frame on screen is the state-0 cell-7 draw (frame 15).
  for (let i = 0; i < 15; i += 1) adapter.tick(50);
  let plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.state, plan.counter, plan.spriteCell],
    ['logo-in', 0, 14, 7]);
  assert.equal(adapter.handleKey('OK'), 'inert', 'EventMgr_KeyPressed ignores every key while active != 0xFF');
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.state, plan.counter, plan.spriteCell],
    ['logo-in', 0, 14, 7], 'an inert key must not jump to the not-yet-drawn state-1 static frame');

  // Fade: frame 27 draws state 2 counter 0 (alpha 0) while the live counter is 1.
  for (let i = 0; i < 12; i += 1) adapter.tick(50); // 27 due frames total
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.counter, plan.draws.find((d) => d.kind === 'fade')?.alphaPct],
    ['fade', 0, 0]);
  assert.equal(adapter.handleKey('OK'), 'inert');
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.counter, plan.draws.find((d) => d.kind === 'fade')?.alphaPct],
    ['fade', 0, 0], 'the pre-step fade frame is still presented after the inert press');
  assert.equal(adapter.handlePointer(120, 200), 'inert');
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.counter], ['fade', 0], 'inert touches keep the snapshot too');
});
