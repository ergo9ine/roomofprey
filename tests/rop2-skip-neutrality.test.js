/** RoP2 skip-drive bank neutrality lock (HONESTY pass, item 7b, no browser).
 *
 * The G6 fast lane's ONLY deviation from plain play is the real-time
 * throttle: the plan pump arms the game's own fixed skip flag
 * (`setSkipEvent` -> the base `tickSkipping` movieSkip policy) around each
 * verb drain, while selects/popups/minigame handoffs/gameover still stop and
 * are answered from the same pick FIFO. That makes the fast lane a valid
 * model-consistency regression lock ONLY if the skip pump is BANK-NEUTRAL.
 * This test pins it on the Node VM: every one of the 30 frozen fast plans is
 * replayed from its embedded checkpoint envelope twice — once with the skip
 * drive disarmed, once armed exactly like boot.js `pumpRoute` — and the
 * per-step run banks must be deep-equal.
 *
 * Missing-pack policy (HONESTY pass 7a): with the .analysis/rop2 source
 * corpus present, an unstaged public/assets2 FAILS (CI cannot silently
 * skip); with no corpus either, the skip is legitimate.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { roP2PackState, loadRoP2StagedModel, fastRouteSkipNeutrality } from './headless/rop2-scene-model.mjs';
import { ROP2_FAST_ROUTES, ROP2_FAST_ENDINGS } from './headless/rop2-fast-routes-data.mjs';

const packState = roP2PackState();

function packDecision(t) {
  if (packState.staged) return true;
  if (packState.sourcePresent) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present at .analysis/rop2/assets but public/assets2 is missing). ${packState.hint}`);
  }
  t.skip('RoP2 pack not staged and no source corpus present (dev checkout)');
  return false;
}

test('skip-drive neutrality: all 30 fast plans replay with byte-identical per-step banks armed vs disarmed', (t) => {
  if (!packDecision(t)) return;
  const model = loadRoP2StagedModel();
  assert.ok(model, 'staged scenario + content load through the genuine product readers');
  let comparedSteps = 0;
  for (const id of ROP2_FAST_ENDINGS) {
    const route = ROP2_FAST_ROUTES[id];
    assert.ok(route.plan.fast?.skip === true, `ending ${id}: the fast plan is skip-driven (this test is about that flag)`);
    const runs = fastRouteSkipNeutrality(model, route);
    assert.ok(runs.plain.length > 0 && runs.skip.length === runs.plain.length,
      `ending ${id}: both runs executed the same step count (${runs.skip.length} vs ${runs.plain.length})`);
    for (let i = 0; i < runs.plain.length; i += 1) {
      assert.deepEqual(runs.skip[i], runs.plain[i],
        `ending ${id}: step ${i} bank must be identical with the skip drive armed vs disarmed (skip-neutrality is the foundation of the fast lane)`);
      comparedSteps += 1;
    }
  }
  assert.ok(comparedSteps >= 30, `per-step banks compared across all 30 plans (${comparedSteps} steps)`);
});
