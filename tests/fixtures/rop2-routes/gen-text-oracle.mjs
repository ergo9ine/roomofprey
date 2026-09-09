/** Regenerate tests/headless/rop2-fast-text-oracle.mjs — the frozen per-step
 *  textbox textId oracle for the G6 fast tails (HONESTY pass). Recomputed
 *  through the same Node scene model the browser drivers audit with
 *  (tests/headless/rop2-scene-model.mjs `auditFastRoute`): for every fast
 *  route, the `textbox` effects (VM op21 with the resolved string id) per
 *  executed tail step. Run: node tests/fixtures/rop2-routes/gen-text-oracle.mjs
 *  (part of `npm run rop2:regen`, after gen-fast-data).
 */
import fs from 'node:fs';
import { loadRoP2StagedModel, roP2PackState, auditFastRoute } from '../../../tests/headless/rop2-scene-model.mjs';
import { ROP2_FAST_ROUTES, ROP2_FAST_ENDINGS } from '../../../tests/headless/rop2-fast-routes-data.mjs';

const HERE = new URL('.', import.meta.url);
const state = roP2PackState();
if (!state.staged) {
  console.error(`rop2:regen: ${state.hint}`);
  process.exit(1);
}
const model = loadRoP2StagedModel();
const out = {};
let totalIds = 0;
let totalPopups = 0;
for (const id of ROP2_FAST_ENDINGS) {
  const audit = auditFastRoute(model, ROP2_FAST_ROUTES[id]);
  if (audit.reject !== null) {
    console.error(`ending ${id}: tail audit rejected at step ${audit.reject.n} (${audit.reject.tag}) — the oracle would freeze an excluded route; re-derive first`);
    process.exit(1);
  }
  out[id] = audit.textIds;
  totalIds += audit.textIds.reduce((n, s) => n + s.textIds.length, 0);
  const popups = audit.stepEffects.reduce((n, effs) => n + effs.filter((e) => e.type === 'popup').length, 0);
  totalPopups += popups;
  if (popups) console.log(`ending ${id}: ${popups} acquisition popups across the tail`);
}

const body = `/** RoP2 fast-tail frozen TEXTBOX textId oracle (HONESTY pass; GENERATED
 * by tests/fixtures/rop2-routes/gen-text-oracle.mjs through the same scenario
 * model the drivers audit with — npm run rop2:regen; never hand-edit).
 *
 * For every fast route, the per-step 'textbox' effects (VM op21 -> effect
 * type 'textbox' with the resolved string id) across the executed tail
 * steps. 'textMissing' effects must be zero: op21 raises textMissing exactly
 * when mapStringSafe decodes the scenario string bank to an EMPTY page, so
 * this frozen sequence + the per-step textMissing assertion in the fast
 * driver catch string-decode regressions that used to render silently empty
 * textboxes with a green gate. Lock test: tests/rop2-fast-routes-data.test.js.
 */
export const ROP2_FAST_TEXT_IDS = ${JSON.stringify(out, null, 1).replace(/\n/g, '\n')};
`;
fs.writeFileSync(new URL('../../../tests/headless/rop2-fast-text-oracle.mjs', HERE), body);
console.log(`wrote tests/headless/rop2-fast-text-oracle.mjs (${Object.keys(out).length} endings, ${totalIds} textIds, ${totalPopups} popups)`);
