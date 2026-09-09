/** Freeze the derived RoP3 model routes into ending-N.json (ANALYSIS ONLY).
 *
 * For every ending the beam can drive through the live VM, this writes the
 * frozen route record (per-step bank oracle, terminal, site, picks, navigation)
 * and then COLD-REPLAYS it with _replay.mjs; a route that does not replay
 * exit-0 is NOT frozen — it is recorded as a finding in derived.json.
 *
 * Run: node tests/fixtures/rop3-routes/freeze.mjs [--only=...] [--width=N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchEnding, SITES, collectNeeds, ENTER_GATE_REJECTS, enterHopVerdicts } from './derive.mjs';
import { bankView } from './lib.mjs';
import { replayEnding } from './_replay.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const META = JSON.parse(fs.readFileSync(path.join(HERE, 'endings-meta.json'), 'utf8')).endings;

function verbToAction(verb) {
  switch (verb.kind) {
    case 'enter': return { enter: verb.scene };
    case 'door': return { door: verb.ev };
    case 'edge': return { edge: verb.slot };
    case 'useItem': return { useItem: verb.slot };
    case 'useChar': return { useChar: verb.char };
    case 'waitTimer': return { waitTimer: 'expire' };
    default: throw new Error(`verbToAction: ${JSON.stringify(verb)}`);
  }
}

function terminalOf(session, id) {
  if (session.wait === 'gameover') {
    return { kind: 'gameover', mapId: session.mapId, gameoverId: session.pendingRequest.id, profileEndings: [...session.profile.endings] };
  }
  return { kind: 'unlock', mapId: session.mapId, profileEndings: [...session.profile.endings] };
}

/**
 * Attribute the terminal to the static site that ACTUALLY fired, not the
 * derivator's first-listed candidate: the death/unlock scene (session.mapId
 * at the hit) plus the ending arg select the static site in THAT scene,
 * preferring the func chunk the gameover park is holding. Multi-site endings
 * (4: scenes 22/23; 22: scenes 84/85/88; 26: scenes 142/143) otherwise freeze
 * a twin-scene site the route never stood in. Falls back to the search site
 * when the terminal scene holds no static site for this id (never fabricates
 * one — every returned site exists in the scenario bytes).
 */
function actualSite(searchSite, session, id) {
  const cands = (SITES.get(id) ?? []).filter((s) => s.scene === session.mapId);
  if (!cands.length) return searchSite;
  const head = session.wait === 'gameover' ? session.funcQueue?.[0] : null;
  return cands.find((s) => head && s.funcChunk === head.id) ?? cands[0];
}

export function freezeEnding(id, { width = 48, budgetMs = 60000, budget = 12000, needsDepth = 2, maxDepth = 14 } = {}) {
  if (!SITES.has(id)) return { status: 'NO-SITE' };
  const r = searchEnding(id, { width, budgetMs, budget, needsDepth, maxDepth });
  if (!r) return {
    status: 'UNREACHED',
    needs: collectNeeds(SITES.get(id)[0]),
    // Teleport-hit vetoes the beam recorded while failing (RoP2 shape): the
    // per-enter gate rejections that kept teleport hits from freezing.
    enterGateRejects: (ENTER_GATE_REJECTS.get(id) ?? []).slice(-3),
  };
  const site = actualSite(r.site, r.session, id);
  const steps = r.steps.map((s, i) => ({ n: i, beforeMap: s.beforeMap, action: verbToAction(s.verb), bank: s.bank }));
  const facadeEnters = steps.filter((s) => s.action.enter !== undefined).length;
  // Belt-and-braces: the search vetoes teleport hits, but a frozen route with
  // an illegitimate enter must NEVER be written — fail loudly instead.
  const verdicts = enterHopVerdicts(steps, r.openingBank);
  const bad = verdicts.find((v) => v.verdict !== 'LEGITIMATE');
  if (bad) {
    return {
      status: 'REPLAY-FAILED',
      message: `per-enter gate veto after search: ${bad.reason}`,
      needs: r.needs,
      enterGateRejects: (ENTER_GATE_REJECTS.get(id) ?? []).slice(-3),
    };
  }
  // In-engine op61 transitions only: a bank.mapId change with no `enter`
  // action (the replay lock asserts the same). The opening 0 -> 1 transit is
  // part of the opening bank, not a frozen step, so it is not counted here.
  const inEngineTransitions = steps.filter((s, k) => k > 0
    && s.bank.mapId !== steps[k - 1].bank.mapId && s.action.enter === undefined).length;
  const route = {
    ending: id,
    status: 'VERIFIED-MODEL',
    title: META[id]?.title ?? null,
    section: META[id]?.section ?? null,
    site,
    needs: r.needs,
    steps,
    picks: r.picks,
    // The bank right after the opening drain (fresh game -> first-room idle).
    // The per-enter gate audits step-0 enters against it, and _replay.mjs
    // asserts it replays byte-identically — it is part of the frozen oracle.
    openingBank: r.openingBank,
    terminal: terminalOf(r.session, id),
    navigation: { navigated: facadeEnters === 0, facadeEnters, inEngineTransitions },
  };
  const file = path.join(HERE, `ending-${id}.json`);
  fs.writeFileSync(file, JSON.stringify(route, null, 1) + '\n');
  try {
    const summary = replayEnding(id, { quiet: true });
    return { status: 'REACHED', steps: steps.length, terminal: summary.terminal, site };
  } catch (e) {
    fs.rmSync(file, { force: true });
    return { status: 'REPLAY-FAILED', message: e.message, needs: r.needs };
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name, dflt) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : dflt; };
  const onlyArg = String(arg('only', 'all'));
  const isOnly = onlyArg !== 'all';
  const only = isOnly ? onlyArg.split(',').map(Number) : [...Array(30).keys()];
  const width = Number(arg('width', 48));
  const budgetMs = Number(arg('budget-ms', 60000));
  const budget = Number(arg('budget', 12000));
  const maxDepth = Number(arg('max-depth', 14));
  const needsDepth = Number(arg('needs-depth', 2));
  // MERGE, never replace: an --only run refreshes just the selected records
  // in place — every other id keeps its current record. (A previous shape
  // rebuilt `derived` from {} and rewrote derived.json with only the selected
  // ids, silently discarding the other 29 entries; hand-repaired twice.)
  const derivedPath = path.join(HERE, 'derived.json');
  const prev = isOnly ? JSON.parse(fs.readFileSync(derivedPath, 'utf8')) : null;
  const prevCount = isOnly ? Object.keys(prev.endings ?? {}).length : 0;
  const derived = isOnly ? { ...(prev.endings ?? {}) } : {};
  for (const id of only) {
    const t0 = Date.now();
    const res = freezeEnding(id, { width, budgetMs, budget, maxDepth, needsDepth });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    derived[id] = res;
    console.log(`E${id}: ${res.status}${res.message ? ' — ' + res.message : ''} (${secs}s)`);
  }
  // Guard: the index must never shrink. Fail loudly WITHOUT writing, so a
  // future refactor that drops the merge above cannot silently truncate the
  // corpus again.
  const afterCount = Object.keys(derived).length;
  if (isOnly && afterCount < prevCount) {
    console.error(`freeze --only ABORTED: merged record count ${afterCount} < previous ${prevCount} — derived.json NOT written`);
    process.exit(1);
  }
  const reached = Object.values(derived).filter((r) => r.status === 'REACHED').length;
  fs.writeFileSync(derivedPath, JSON.stringify({
    note: 'per-ending derivation status; REACHED routes are frozen as ending-N.json and cold-replayed by tests/rop3-routes.test.js',
    reached, total: afterCount,
    endings: derived,
  }, null, 1) + '\n');
  console.log(`frozen ${reached}/${afterCount}${isOnly ? ` (${only.length} re-frozen this run)` : ''}`);
}