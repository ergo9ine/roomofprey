/** Pack-4 native parity — the three achievement bars (audit 2026-10-01, `[rop4-parity-saves]`).
 *
 *  Vectors: `tools/rop-audit/rop4-achievement-cpu.py` -> `tests/fixtures/rop4-parity-saves/achievement-vectors.json`: the
 *  SHIPPED ColEnd (5,8) / Keyword (5,7) / Mission (5,9) frames under Unicorn (GameImpl::update + SDKCanvas::paint, the real
 *  UI scene) over a spread of collection states; the bar's GrpMgr::DrawImage calls (record, x, y) and the cells it read.
 *
 *  Facts pinned:
 *   - segment 0 is the HEAD cap df2185_0, 1..budget-2 the df2186_0 fill, the last (i != 0) the df2187_0 tail; a budget of 1
 *     is the head alone — unreachable, the smallest budget is 2 (`cmp r3,#0 / bne` @0xd3724 / @0x52778 / @0xa6474, `cmp r5,sb` @0xd36c0) — the port tiled a fill at 0;
 *   - all three bars sit at (106 + 10 + i, 42 + 31): component 8's live position + 0xa / 0x1f;
 *   - budget = ((attain * 100) / total) * 216 / 100 (idiv then the 0x51eb851f magic; Mission total 24 via 0x2aaaaaab);
 *   - the Keyword bar's attainment is the OPEN count: ANY non-zero 2-bit field (GetCountAllOpenKeyword @0x90838 `tst r2,#3`),
 *     known AND read-marked — the port's `known` counted field 1 only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildAchievementBarSegments, calculateAchievementBudget, planAchievementBarForFrame, achievementBarAnchor,
} from '../src/render/rop4/achievement.js';
import { buildKeywordFrame } from '../src/render/rop4/notebook.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop4-parity-saves/achievement-vectors.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets4/content.json'), 'utf8'));

const asSegs = (bar) => bar.map(([rec, x, y]) => [rec, x, y]);
const portSegs = (layout) => layout.segments.map((s) => [s.asset, s.x, s.y]);

for (const [frame, key, total] of [['colend', 'colend', 40], ['keyword', 'keyword', 200], ['mission', 'mission', 24]]) {
  test(`Unicorn: the ${frame} bar replays ${V[key].length} states (budget, head / fill / tail assets, positions)`, () => {
    const anchor = achievementBarAnchor(frame);
    assert.deepEqual([anchor.x, anchor.y], [106, 42], 'component 8 live position');
    for (const v of V[key]) {
      assert.equal(v.cells.total, total, `${frame} n=${v.n} total cell`);
      const layout = buildAchievementBarSegments({ scalar: v.cells.attain, total, anchorX: anchor.x, anchorY: anchor.y, head: true });
      assert.equal(layout.budget, v.bar.length, `${frame} n=${v.n} budget`);
      assert.deepEqual(portSegs(layout), asSegs(v.bar), `${frame} n=${v.n} draw calls`);
      assert.equal(calculateAchievementBudget(v.cells.attain, total), v.bar.length);
    }
    // the smallest non-zero budget is 2 (one percent = 2 px): head + tail; a budget of 1 is unreachable natively
    assert.deepEqual(buildAchievementBarSegments({ scalar: 2, total: 200, head: true }).segments.map((s) => s.asset), ['df2185_0', 'df2187_0']);
    assert.equal(buildAchievementBarSegments({ scalar: 1, total: 40 }).segments[0].asset, 'df2186_0', 'the battle gauge strip keeps a fill at 0');
  });
}

test('the frame plans carry the head cap and the Mission frame\'s own count cell reaches 24 through the all-set chain', () => {
  const plan = planAchievementBarForFrame('colend', { unlocked: 17, total: 40 });
  assert.equal(plan.headAsset, 'df2185_0');
  assert.equal(plan.segments[0].asset, 'df2185_0');
  assert.equal(plan.segments.at(-1).asset, 'df2187_0');
  assert.equal(plan.headCount + plan.fillCount + plan.tailCount, plan.budget);
  const m23 = V.mission.find((v) => v.n === 23);
  assert.equal(m23.cells.attain, 24, '23 set missions chain to mission 23 (SetMissionSwitch @0x92a48): 24 cells, full bar');
  assert.equal(m23.bar.length, 216);
});

test('Unicorn: the Keyword bar counts ANY non-zero field (known + read-marked), not field 1 alone', () => {
  const keywords = CONTENT.keywords;
  for (const v of V.keyword) {
    // rebuild a bank with n entries carrying the recorded state mix
    const fields = new Array(200).fill(0);
    const mix = [];
    for (const [s, c] of Object.entries(v.states)) for (let i = 0; i < c; i += 1) mix.push(Number(s));
    mix.forEach((state, i) => { fields[i * Math.floor(200 / Math.max(1, mix.length))] = state; });
    const frame = buildKeywordFrame({ fieldOf: (id) => fields[id], keywords, page: 0 });
    assert.equal(frame.achievement.scalar, v.cells.attain, `n=${v.n}: bar scalar = open count`);
    assert.equal(frame.achievement.budget, v.bar.length, `n=${v.n}: bar length`);
  }
});
