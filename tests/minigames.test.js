/** Common minigame pack: native goldens for all seven IDs (contract evidence). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createMiniGame,
  MiniGameSession,
  buildHostResolution,
  successFlagFor,
  PUZ_INITIAL,
  PUZ_GOAL,
  PUZ_SOLUTION_TRACE,
  LOCK_ANSWERS,
  INSTRUCTION_TEXTS,
  ORIGIN_MAPS,
} from '../src/minigames/index.js';
import { slateLimitsFromAssets } from '../src/minigames/index.js';

const interact = (s) => {
  assert.equal(s.snapshot().popup, 0);
  s.dispatch({ type: 'confirm' });
  assert.equal(s.snapshot().popup, -1);
  return s;
};

const succeed = (s) => {
  assert.equal(s.snapshot().popup, 2);
  s.dispatch({ type: 'confirm' });
  const r = s.takeResult();
  assert.equal(r.outcome, 'success');
  return r;
};

describe('minigames: id validation + instructions', () => {
  it('rejects IDs outside 0..6', () => {
    for (const bad of [-1, 7, 99, 1.5, '2', null]) {
      assert.throws(() => createMiniGame(bad), /0\.\.6/);
    }
  });
  it('instruction confirm consumes one input without acting', () => {
    const s = createMiniGame(0);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, -1);
    assert.deepEqual(s.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    // game actions before instructions are rejected
    const t = createMiniGame(0);
    assert.throws(() => t.dispatch({ type: 'hit', index: 0 }), /interaction/);
  });
  it('original instruction strings bundled verbatim', () => {
    assert.equal(INSTRUCTION_TEXTS.length, 20);
    assert.equal(INSTRUCTION_TEXTS[0], '약한 벽을 망치로 부수고 탈출하라');
    assert.equal(INSTRUCTION_TEXTS[4], '뜨거운 김을 쐬어 숨겨진 문자들을 찾아라');
    // Approved ROP1-B318 (S20-04): entries 8/9/18 serve the standard
    // loanwords '블록' / '도어록' instead of the shipped '블럭' / '도어락'.
    assert.equal(INSTRUCTION_TEXTS[8], '흩어진 블록을 순서대로 배열하라');
    assert.equal(INSTRUCTION_TEXTS[12], '문장 안에 숨겨진 힌트를 찾아라');
    // Approved ROP1-B319 (S20-05): entry 16 serves '세 자리'.
    assert.equal(INSTRUCTION_TEXTS[16], '세 자리 숫자로 된 암호를 입력하라');
    assert.equal(INSTRUCTION_TEXTS[18], '도어록 해제');
  });
  it('generated minigames.json matches bundled strings', () => {
    const j = JSON.parse(readFileSync(new URL('../public/assets/minigames.json', import.meta.url), 'utf-8'));
    assert.equal(j.entries.length, 20);
    // minigames.json stays shipped; bundled constants carry the approved
    // ROP1-B318 (8/9/18) and ROP1-B319 (16) corrections.
    const expected = j.entries.map((e) => e.text);
    expected[8] = '흩어진 블록을 순서대로 배열하라';
    expected[9] = '화면터치:블록이동;확인:완료';
    expected[16] = '세 자리 숫자로 된 암호를 입력하라';
    expected[18] = '도어록 해제';
    assert.deepEqual([...INSTRUCTION_TEXTS], expected);
  });
});

describe('minigames ID0 wall breaking', () => {
  it('14 hits is not broken, 15 is; cap holds', () => {
    const s = interact(createMiniGame(0));
    for (let i = 0; i < 14; i += 1) s.dispatch({ type: 'hit', index: 0 });
    assert.equal(s.snapshot().counters[0], 14);
    assert.equal(s.snapshot().popup, -1);
    s.dispatch({ type: 'hit', index: 0 });
    assert.equal(s.snapshot().counters[0], 15);
    s.dispatch({ type: 'hit', index: 0 });
    assert.equal(s.snapshot().counters[0], 15);
  });
  it('five regions at 15 plus one at 14 is not success', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      const n = r === 5 ? 14 : 15;
      for (let i = 0; i < n; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, -1);
  });
  it('all six at 15 opens success; confirm emits flag 104 once', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      for (let i = 0; i < 15; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 104);
    assert.equal(r.originMap, 17);
    assert.equal(s.takeResult(), null);
    assert.throws(() => s.dispatch({ type: 'confirm' }), /complete/);
  });
  it('old-14 hit requests sound 8 + shake', () => {
    const s = interact(createMiniGame(0));
    for (let i = 0; i < 14; i += 1) s.dispatch({ type: 'hit', index: 2 });
    s.drainEffects();
    s.dispatch({ type: 'hit', index: 2 });
    const fx = s.drainEffects();
    assert.ok(fx.some((e) => e.type === 'sound' && e.id === 8));
    assert.ok(fx.some((e) => e.type === 'shake'));
  });
});

describe('minigames ID1 steam reveal', () => {
  const heatTo = (s, index, ms) => {
    s.dispatch({ type: 'press', index, atMs: 100000 });
    s.tick(100000 + ms);
    s.dispatch({ type: 'release', atMs: 100000 + ms });
    s.didRender();
    s.tick(100000 + ms); // next Process observes the just-painted stages
  };
  it('single region is not success; subset [0,1,2,5] is', () => {
    const s = interact(createMiniGame(1));
    heatTo(s, 0, 2000);
    assert.equal(s.snapshot().popup, -1);
    heatTo(s, 1, 2000);
    heatTo(s, 2, 2000);
    assert.equal(s.snapshot().popup, -1);
    heatTo(s, 5, 2000);
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 105);
    assert.equal(r.originMap, 19);
  });
  it('regions 3/4 may stay cold', () => {
    const s = interact(createMiniGame(1));
    for (const i of [0, 1, 2, 5]) heatTo(s, i, 1600);
    assert.equal(s.snapshot().popup, 2);
    assert.deepEqual(
      s.snapshot().heat.slice(3, 5),
      [0, 0],
    );
  });
  it('tick alone never wins before didRender', () => {
    const s = interact(createMiniGame(1));
    for (const i of [0, 1, 2, 5]) {
      s.dispatch({ type: 'press', index: i, atMs: 5000 });
      s.tick(5000 + 2000);
      s.dispatch({ type: 'release', atMs: 5000 + 2000 });
    }
    assert.equal(s.snapshot().popup, -1);
    s.didRender();
    assert.equal(s.snapshot().popup, -1); // painting does not run Process
    s.tick(7000);
    assert.equal(s.snapshot().popup, 2);
  });
  it('hold accumulates from current heat and caps at 4000', () => {
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 0, atMs: 1000 });
    s.tick(1000 + 800);
    s.dispatch({ type: 'release', atMs: 1800 });
    assert.ok(s.snapshot().heat[0] >= 799 && s.snapshot().heat[0] <= 800);
    s.dispatch({ type: 'press', index: 0, atMs: 5000 });
    s.tick(5000 + 9000);
    s.dispatch({ type: 'release', atMs: 14000 });
    assert.equal(s.snapshot().heat[0], 4000);
  });
  it('native trace 1: five 100ms taps leave heat at 0', () => {
    // Each hold tick is <= 400ms so the hold gate never writes heat, and
    // key-up never writes heat either: heat remains 0 (was: 500).
    const s = interact(createMiniGame(1));
    let t = 20000;
    for (let k = 0; k < 5; k += 1) {
      s.dispatch({ type: 'press', index: 0, atMs: t });
      s.tick(t + 100);
      s.dispatch({ type: 'release', atMs: t + 100 });
      t += 1000;
    }
    assert.equal(s.snapshot().heat[0], 0);
    s.didRender();
    assert.equal(s.snapshot().popup, -1);
  });
  it('native trace 2: unpainted heat takes the warm 3000ms grace', () => {
    // Press@1000, tick@2600 writes heat 1600, release@2600 before any
    // paint. The previous derived stage is the initial 0, not 2, so the
    // grace is 3000ms (was: 10000ms from freshly derived heat).
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 0, atMs: 1000 });
    s.tick(2600);
    assert.equal(s.snapshot().heat[0], 1600);
    s.dispatch({ type: 'release', atMs: 2600 });
    assert.equal(s.snapshot().decayDelay[0], 3000);
    s.tick(2600 + 2999);
    assert.equal(s.snapshot().heat[0], 1600);
    s.tick(2600 + 3000);
    assert.equal(s.snapshot().heat[0], 1600); // grace-expiry pass cools nothing
    assert.equal(s.snapshot().decayDelay[0], 0);
    s.tick(2600 + 3000 + 600);
    assert.equal(s.snapshot().heat[0], 1000);
  });
  it('native trace 3: grace expiry resets the timestamp without cooling', () => {
    // Heat 800, painted (stage 0), released@1800; decay ticks @5300/@5400
    // give heat 800 then 700 (was: 300 then 200 via overshoot subtraction).
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 0, atMs: 1000 });
    s.tick(1800);
    s.dispatch({ type: 'release', atMs: 1800 });
    assert.equal(s.snapshot().heat[0], 800);
    s.didRender();
    assert.equal(s.snapshot().stages[0], 0);
    s.tick(5300);
    assert.equal(s.snapshot().heat[0], 800);
    s.tick(5400);
    assert.equal(s.snapshot().heat[0], 700);
  });
  it('hot painted regions take the 10000ms grace', () => {
    const s = interact(createMiniGame(1));
    heatTo(s, 0, 2000);
    assert.equal(s.snapshot().heat[0], 2000);
    // Release recorded while the rendered stage was 2 only if a paint saw
    // heat>=1500: heatTo paints after release, so this release used the
    // warm grace. Reheat, paint first, then release for the hot grace.
    const t = interact(createMiniGame(1));
    t.dispatch({ type: 'press', index: 0, atMs: 50000 });
    t.tick(52000);
    t.didRender(); // stage 2 now rendered
    t.dispatch({ type: 'release', atMs: 52000 });
    assert.equal(t.snapshot().decayDelay[0], 10000);
    t.tick(52000 + 9999);
    assert.equal(t.snapshot().heat[0], 2000);
    t.tick(52000 + 10000);
    assert.equal(t.snapshot().heat[0], 2000);
    t.tick(52000 + 10000 + 700);
    assert.equal(t.snapshot().heat[0], 1300);
  });
  it('cancelPress abandons the hold with no grace and frozen heat', () => {
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 1, atMs: 7000 });
    s.tick(7800);
    assert.equal(s.snapshot().heat[1], 800);
    s.dispatch({ type: 'cancelPress' });
    assert.equal(s.snapshot().heat[1], 800);
    assert.equal(s.snapshot().releasedAt[1], null);
    s.tick(50000);
    assert.equal(s.snapshot().heat[1], 800);
  });
});

describe('minigames ID2 sliding puzzle', () => {
  it('initial board is the exact native array', () => {
    const s = interact(createMiniGame(2));
    assert.deepEqual(s.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 7, 99]);
    assert.deepEqual([...PUZ_INITIAL], [6, 0, 5, 1, 4, 2, 3, 7, 99]);
    assert.deepEqual([...PUZ_GOAL], [0, 1, 2, 3, 4, 5, 6, 7, 99]);
  });
  it('illegal moves leave the board unchanged (incl. row wrap)', () => {
    const s = interact(createMiniGame(2));
    const before = s.snapshot().board;
    s.dispatch({ type: 'move', cell: 0 }); // 6 not adjacent to empty@8
    assert.deepEqual(s.snapshot().board, before);
    s.dispatch({ type: 'move', cell: 8 }); // clicking the empty cell
    assert.deepEqual(s.snapshot().board, before);
    // row-boundary: cell 2 (row0) vs empty must not wrap to row1
    const t = interact(createMiniGame(2));
    // move empty up-left area legally first, then verify wrap rejected:
    // after initial, empty@8; cell 5 IS adjacent (ok), cell 2 is not.
    t.dispatch({ type: 'move', cell: 2 });
    assert.deepEqual(t.snapshot().board, before);
  });
  it('22-move native trace solves; confirm then success+flag 106', () => {
    const s = interact(createMiniGame(2));
    assert.equal(PUZ_SOLUTION_TRACE.length, 22);
    for (const cell of PUZ_SOLUTION_TRACE) s.dispatch({ type: 'move', cell });
    assert.deepEqual(s.snapshot().board, [...PUZ_GOAL]);
    assert.equal(s.snapshot().popup, -1); // no auto-submit
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 106);
    assert.equal(r.originMap, 20);
  });
  it('wrong board confirms to failure with no flag', () => {
    const s = interact(createMiniGame(2));
    s.dispatch({ type: 'move', cell: 7 }); // one legal move, unsolved
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, 3);
    s.dispatch({ type: 'confirm' });
    const r = s.takeResult();
    assert.equal(r.outcome, 'failure');
    assert.equal(r.successFlag, null);
  });
});

describe('minigames ID3 slate clue', () => {
  it('starts at max offsets, clamps to [0,limit], selects layers', () => {
    const s = interact(createMiniGame(3));
    // Approved ROP1-B44 (S14-02): positions start at limits using piece heights
    assert.deepEqual(s.snapshot().positions, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
    s.dispatch({ type: 'slateMove', layer: 0, dx: 500, dy: 500 });
    assert.deepEqual(s.snapshot().positions[0], { x: 77, y: 122 });
    s.dispatch({ type: 'slateMove', layer: 0, dx: -1000, dy: -1000 });
    assert.deepEqual(s.snapshot().positions[0], { x: 0, y: 0 });
    s.dispatch({ type: 'slateMove', direction: 'right', heldMs: 600 });
    assert.equal(s.snapshot().positions[0].x, 3);
    s.dispatch({ type: 'selectLayer', layer: 2 });
    assert.equal(s.snapshot().selectedLayer, 2);
  });
  it('slate never wins: confirm is a no-op, exit returns without flag', () => {
    const s = interact(createMiniGame(3));
    s.dispatch({ type: 'slateMove', layer: 1, dx: -5, dy: -5 });
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, -1);
    assert.equal(s.peekResult(), null);
    s.dispatch({ type: 'exit' });
    const r = s.takeResult();
    assert.equal(r.outcome, 'return');
    assert.equal(r.successFlag, null);
    // The slate UI still never opens success; the native table entry is 107.
    assert.equal(successFlagFor(3, 'success'), 107);
  });
  it('Approved ROP1-B44 (S14-02): limits derive from asset dims subtracting height for y', () => {
    const kids = Array.from({ length: 9 }, (_, i) => ({ w: 10, h: 10 }));
    kids[2] = { w: 120, h: 146 };
    kids[3] = { w: 43, h: 24 };
    kids[5] = { w: 51, h: 49 };
    kids[7] = { w: 97, h: 94 };
    assert.deepEqual(slateLimitsFromAssets(kids), [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
  });
});

describe('minigames ID4/5/6 three-digit lock', () => {
  it('native answers are 931/486/415', () => {
    assert.deepEqual([...LOCK_ANSWERS[4]], [9, 3, 1]);
    assert.deepEqual([...LOCK_ANSWERS[5]], [4, 8, 6]);
    assert.deepEqual([...LOCK_ANSWERS[6]], [4, 1, 5]);
  });
  it('correct value needs confirmation; wrong value fails', () => {
    const s = interact(createMiniGame(4));
    s.dispatch({ type: 'setDigits', digits: [9, 3, 1] });
    assert.equal(s.snapshot().popup, -1);
    assert.equal(s.peekResult(), null);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 108);
    assert.equal(r.originMap, 22);
    const f = interact(createMiniGame(4));
    f.dispatch({ type: 'setDigits', digits: [0, 0, 0] });
    f.dispatch({ type: 'confirm' });
    assert.equal(f.snapshot().popup, 3);
    f.dispatch({ type: 'confirm' });
    const fr = f.takeResult();
    assert.equal(fr.outcome, 'failure');
    assert.equal(fr.successFlag, null);
  });
  it('answers are ID-specific; 5/6 share flag 109', () => {
    for (const [id, digits, flag, origin] of [[5, [4, 8, 6], 109, 25], [6, [4, 1, 5], 109, 25]]) {
      const s = interact(createMiniGame(id));
      s.dispatch({ type: 'setDigits', digits: [9, 3, 1] }); // ID4 answer must fail here
      s.dispatch({ type: 'confirm' });
      assert.equal(s.snapshot().popup, 3, `id ${id} must reject 931`);
      const t = interact(createMiniGame(id));
      t.dispatch({ type: 'setDigits', digits });
      t.dispatch({ type: 'confirm' });
      const r = succeed(t);
      assert.equal(r.successFlag, flag);
      assert.equal(r.originMap, origin);
    }
  });
  it('exhaustive: all 1000 inputs per lock accept exactly its answer', () => {
    for (const [id, answer] of [[4, [9, 3, 1]], [5, [4, 8, 6]], [6, [4, 1, 5]]]) {
      let accepted = 0;
      for (let n = 0; n < 1000; n += 1) {
        const digits = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
        const s = interact(createMiniGame(id));
        s.dispatch({ type: 'setDigits', digits });
        s.dispatch({ type: 'confirm' });
        if (s.snapshot().popup === 2) {
          accepted += 1;
          assert.deepEqual(digits, answer, `id ${id} accepted ${digits}`);
        }
      }
      assert.equal(accepted, 1);
    }
  });
  it('digit stepping wraps modulo 10', () => {
    const s = interact(createMiniGame(6));
    s.dispatch({ type: 'digit', index: 0, dir: 'down' });
    assert.equal(s.snapshot().digits[0], 9);
    s.dispatch({ type: 'digit', index: 0, dir: 'up' });
    assert.equal(s.snapshot().digits[0], 0);
  });
});

describe('minigames timer + host adapter', () => {
  it('timer runs only in interaction', () => {
    const s = createMiniGame(2);
    assert.equal(s.isTimerRunning(), false);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.isTimerRunning(), true);
  });
  it('timeout during play is GameOver 0, never event 11', () => {
    const s = interact(createMiniGame(2));
    s.dispatch({ type: 'timeout' });
    const r = s.takeResult();
    assert.equal(r.outcome, 'timeout');
    assert.equal(r.timeoutGameOver, 0);
    assert.equal(r.successFlag, null);
    const res = buildHostResolution(r);
    assert.equal(res.timeoutGameOver, 0);
    assert.equal(res.reloadSameMap, false);
  });
  it('timeout while paused is rejected', () => {
    const s = createMiniGame(2);
    assert.throws(() => s.dispatch({ type: 'timeout' }), /paused/);
  });
  it('host resolution validates flags; failure/return/timeout set nothing', () => {
    assert.equal(buildHostResolution({ id: 0, outcome: 'success', successFlag: 104 }).setFlag, 104);
    assert.equal(buildHostResolution({ id: 3, outcome: 'success', successFlag: 107 }).setFlag, 107);
    for (const outcome of ['failure', 'return', 'timeout']) {
      assert.equal(buildHostResolution({ id: 4, outcome, successFlag: null }).setFlag, null);
    }
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5, 6].map((id) => successFlagFor(id, 'success')),
      [104, 105, 106, 107, 108, 109, 109],
    );
    assert.equal(ORIGIN_MAPS[0], 17);
    assert.equal(ORIGIN_MAPS[5], 25);
  });
  it('each result emitted once', () => {
    const s = interact(createMiniGame(4));
    s.dispatch({ type: 'setDigits', digits: [9, 3, 1] });
    s.dispatch({ type: 'confirm' });
    s.dispatch({ type: 'confirm' });
    const first = s.takeResult();
    assert.equal(first.outcome, 'success');
    assert.equal(s.takeResult(), null);
  });
  it('serialization round-trips mid-play state', () => {
    const s = interact(createMiniGame(2));
    s.dispatch({ type: 'move', cell: 7 });
    const data = s.serialize();
    assert.equal(data.version, 1);
    const t = MiniGameSession.restore(JSON.parse(JSON.stringify(data)));
    assert.deepEqual(t.snapshot().board, s.snapshot().board);
    assert.equal(t.snapshot().popup, -1);
    const w = interact(createMiniGame(0));
    for (let i = 0; i < 7; i += 1) w.dispatch({ type: 'hit', index: 1 });
    const w2 = MiniGameSession.restore(w.serialize());
    assert.deepEqual(w2.snapshot().counters, w.snapshot().counters);
    const st = interact(createMiniGame(1));
    st.dispatch({ type: 'press', index: 2, atMs: 9000 });
    st.tick(11000);
    const st2 = MiniGameSession.restore(st.serialize());
    assert.deepEqual(st2.snapshot().heat, st.snapshot().heat);
    assert.throws(() => MiniGameSession.restore({ version: 999 }), /unsupported/);
  });
  it('no solve()/win() shortcut exists', () => {
    const s = createMiniGame(5);
    assert.equal(typeof s.solve, 'undefined');
    assert.equal(typeof s.win, 'undefined');
  });
});
