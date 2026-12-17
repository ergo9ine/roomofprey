/**
 * rop6-solve / story — the STORY PLANNER (track SV2): New Game, map after map,
 * carrying the kit.
 *
 * `solveStory` (SV1) is greedy: it follows the first exit each map yields and
 * keeps no plan for what a LATER map needs. The planner adds, per map:
 *
 *   - a FORWARD target: the maps the census spine (MC1 storyOrder) plays right
 *     after this one — the exit that leads on, not a hub back-door (a map the
 *     segment already played is avoided unless the spine revisits it); when no
 *     spine target is a ChangeMap exit of the band the spine goes on by a ladder
 *     HOP (the episode menu) and only "any unplayed map" is searched;
 *   - SUBGOALS from the census exit guards (the flags a forward exit's path
 *     checks, the cursor / held items it tests, the op196 Talk code it rides —
 *     `b<id>` / `i<id>` / `talk`): they only ORDER the search (search.mjs
 *     bucketed novelty), the VM still judges every step; map 23's conjunction
 *     (bits 126+129+131, then Talk + choice) is found in 4,736 evaluations where
 *     the plain search finds no exit in 5,000 (tests/rop6-solve.test.js);
 *   - the KIT: items this band grants that a band ahead on the spine tests
 *     (census items[].need) must still be held when the map is left;
 *   - BACKTRACKING by provenance: a map that is stuck for an item or a flag an
 *     EARLIER map of the segment grants / sets is re-solved from that earlier
 *     map with the missing piece as an extra goal (the static grant/set tables
 *     are read from the script bytes);
 *   - WALLS BY NAME: a HARD refusal of the loop (the talent fresh-hold stop of
 *     every op142 belt, `refused:talent-fresh-hold`) or a PASS the store cannot
 *     make (SV3, master HT stores pass chars: the only exits are PASS scripts
 *     whose op208 tests a pass char no shown slot holds — `pass-closed:*`, with
 *     the op194 sites that add it) ends the segment with its frontier plan.
 *
 * SEGMENTS. New Game is ladder serial 0 (row 111, StartGame(1,1,0,111) -> map 21 —
 * the first mission the episode menu lists on a fresh save; PP: New Game plays
 * block 21000). A wall ends it; the next segment starts at the next ladder
 * serial after the last row the segment reached, on the CARRIED store of the
 * previous segment (the mission-row start StartGame(1,1,epi,row) run on the
 * story's own save, as the episode menu does for a listed row). That entry is
 * POSITIONAL — the row is listed on the device only once the wall is passed —
 * and every segment says so (the output carries the store: encodeStore). Nothing
 * is ever seeded: no item, no flag, no verdict, no pass character (on master the
 * pass chars come only from the shipped op194 commands the play itself runs).
 *
 * Every per-map plan is verified by the DSL reference executor (solveMap), and
 * every segment's joined plan is executed from the segment start on ONE exact
 * session (the carried-store divergence switches the rest of the segment to
 * exact replays, as solveStory does).
 */
import { ScriptIndex } from './script-index.mjs';
import { RecipeBook } from './candidates.mjs';
import { makeRoot } from './search.mjs';
import { executePlan } from './plan.mjs';
import { Sim } from './sim.mjs';

// ---------------------------------------------------------------------------
// static facts: the census extract (+ the bytes)
// ---------------------------------------------------------------------------

/**
 * Subgoal atoms of one census `how` (the guards on the path from a head to an exit). `passChecksAt(block)` (optional,
 * from the bytes: `ScriptIndex.info(block).passChecks`) corrects the census's op208 reading (SV3, verify:SV2 MF3): MC1
 * records an op208 as `{cursor, andFlags}` with the PASS CHAR (s16@+10, CheckPassChar @0x198b50) as the first
 * "flag" — when the guard's block has an op208 testing (cursor, andFlags[0]) that entry becomes `p<char>` (a pass
 * character the PASS slot must hold), never `b<char>`.
 */
export function guardAtoms(guards, passChecksAt = null) {
  const out = [];
  for (const g of guards ?? []) {
    if (g.edge === 'mission-code') out.push('talk');
    const w = g.when;
    if (!w || w.positive !== true || w.cmp !== '==' || w.b !== 1) continue;
    if (Array.isArray(w.flag)) for (const f of w.flag) out.push(`b${f}`);
    if (Array.isArray(w.andFlags)) {
      const checks = passChecksAt && Number.isInteger(g.at) ? passChecksAt(g.at) ?? [] : [];
      const isPass = w.andFlags.length > 0 && checks.some((p) => p.item === w.cursor && p.char === w.andFlags[0]);
      if (isPass) out.push(`p${w.andFlags[0]}`);
      for (const f of isPass ? w.andFlags.slice(1) : w.andFlags) out.push(`b${f}`);
    }
    if (Number.isInteger(w.cursor) && w.cursor > 0) out.push(`i${w.cursor}`);
    if (Number.isInteger(w.have) && w.have > 0) out.push(`i${w.have}`);
  }
  return [...new Set(out)];
}

/** The op208 pass-check reader `guardAtoms` / `extractStoryFacts` take, over a ScriptIndex (the shipped bytes). */
export function passChecksFrom(index) {
  return (block) => index.info(block)?.passChecks ?? [];
}

/**
 * The compact, byte-derived facts the planner reads from the MC1 census
 * (`.analysis/rop6/audit/MC1-map-census.json`, validated 92/92 against the
 * hand decodes): the ladder in serial order, the New-Game spine, the ChangeMap
 * exits of every band with the subgoal atoms of each path, and the items a
 * band grants that another band tests. Pinned as
 * `tests/fixtures/rop6-solve/story-facts.json` (regen: regen-facts.mjs). `passChecksAt` (SV3; `passChecksFrom(new
 * ScriptIndex(env.chunks))`) reads op208's pass char from the bytes — the census itself still records it as a flag
 * (handoff to the MC1 census owner); without it the census reading is kept verbatim.
 */
export function extractStoryFacts(census, { passChecksAt = null } = {}) {
  const ladder = census.ladder
    .map((r) => ({ serial: r.serial, row: r.row, block: r.block, epi: r.episode, map: r.firstMap?.map ?? null }))
    .sort((a, b) => a.serial - b.serial);
  const spine = census.storyOrder.order.map((o) => [o.map, o.row ? o.row.row : -1]);
  const exits = {};
  for (const [b, band] of Object.entries(census.bands)) {
    const list = [];
    for (const e of band.edges?.changeMapOut ?? []) {
      const how = (e.how ?? []).map((h) => guardAtoms(h.guards, passChecksAt)).filter((a) => a.length);
      list.push({ block: e.block, target: e.target, talk: !!e.viaTalkButton, how });
    }
    if (list.length) exits[b] = list;
  }
  const items = {};
  for (const it of census.items) {
    const grant = [...new Set(it.grantedIn.map((g) => g.band))].filter((b) => b > 1).sort((a, b) => a - b); // band 1 = the ladder start blocks
    const need = [...new Set([...it.gatedBands, ...(it.haveIn ?? []).map((h) => (typeof h === 'number' ? h : h.band))])].filter((b) => Number.isInteger(b) && b > 0).sort((a, b) => a - b);
    if (!grant.length || !need.some((b) => !grant.includes(b))) continue; // only items another band tests
    items[it.id] = { grant, need, removed: [...new Set(it.removedIn.map((r) => r.band))].sort((a, b) => a - b) };
  }
  return { source: 'MC1-map-census.json', repoHead: census.meta?.repoHead ?? null, ladder, spine, exits, items };
}

export class StoryFacts {
  /** @param env createSolveEnv() @param extract extractStoryFacts(census) (or the pinned fixture) */
  constructor(env, extract) {
    this.env = env;
    this.x = extract;
    if (!env._solveCache) env._solveCache = { recipes: new RecipeBook(env.tables), index: new ScriptIndex(env.chunks) };
    this.index = env._solveCache.index;
    // from the bytes: what each band grants (op107-109), which bits it sets (op195 v != 0), where op142 talent
    // sessions start and where op194 SetSwitchPassChar writes the pass characters
    this.bandGrants = new Map();
    this.bandSets = new Map();
    this.talentBlocks = new Map(); // band -> first op142 block
    this.passCharSites = new Map(); // band -> [block:args]
    this.passCharAdds = new Map(); // pass char -> Set of blocks whose op194 ADDS it (mode byte u8@+10 == 1, T @0x19b4a6-c0)
    for (const b of this.index.blocks()) {
      const i = this.index.info(b.id);
      if (!i) continue;
      const band = Math.floor(b.id / 1000);
      for (const it of i.inserts) addTo(this.bandGrants, band, it);
      for (const s of i.setBits) if (s.val !== 0) addTo(this.bandSets, band, s.id);
      for (const c of b.cmds) {
        if (c.op === 142 && !this.talentBlocks.has(band)) this.talentBlocks.set(band, b.id);
        if (c.op === 194) {
          if (!this.passCharSites.has(band)) this.passCharSites.set(band, []);
          this.passCharSites.get(band).push(`${b.id}:${Array.from(b.stream.subarray(c.at + 8, c.at + 12)).join('.')}`);
          const sx = (v) => ((v & 0xff) ^ 0x80) - 0x80;
          if (sx(b.stream[c.at + 10]) === 1) addTo(this.passCharAdds, sx(b.stream[c.at + 9]), b.id);
        }
      }
    }
    this.next = new Map(); // map -> Set of maps the spine plays right after it
    this.spinePos = new Map(); // map -> first spine index
    const sp = extract.spine;
    for (let i = 0; i < sp.length; i += 1) {
      if (!this.spinePos.has(sp[i][0])) this.spinePos.set(sp[i][0], i);
      if (i + 1 < sp.length && sp[i + 1][0] !== sp[i][0]) addTo(this.next, sp[i][0], sp[i + 1][0]);
    }
  }
  bandOfMap(map) {
    const b = this.env.recordBand(map);
    return b === null || b === undefined ? null : Math.floor(b / 1000);
  }
  /** The maps the spine plays right after `map` anywhere (a static summary; the planner reads `spineAt`). */
  spineNext(map) { return new Set(this.next.get(map) ?? []); }
  /**
   * Where the story stands on the spine: the next occurrence of `map` after `cursor` (within `window` entries)
   * and the next distinct maps after it (`ahead` of them: an excursion that returns inside one drain, like
   * 8 -> 131 -> 8, still names a forward target). The census spine starts at map 8 (MC1 §6.3): before the
   * story reaches it (cursor -1) only map 8 enters it, so an early visit that happens to share a map id with a
   * later spine step (map 16 before 4, map 21 before 133) is never steered by it.
   */
  spineAt(map, cursor, { window = 80, ahead = 3 } = {}) {
    const sp = this.x.spine;
    let pos = -1;
    if (cursor < 0) pos = sp.length && sp[0][0] === map ? 0 : -1;
    else for (let i = cursor + 1; i < Math.min(sp.length, cursor + 1 + window); i += 1) if (sp[i][0] === map) { pos = i; break; }
    const prefer = new Set();
    if (pos >= 0) for (let i = pos + 1; i < sp.length && prefer.size < ahead; i += 1) if (sp[i][0] !== map) prefer.add(sp[i][0]);
    return { pos, prefer };
  }
  /** The spine index just before ladder row `row` first shows its first map (a segment's starting cursor). */
  spineCursorOfRow(row, map) {
    const i = this.x.spine.findIndex(([m, r]) => m === map && r === row);
    return i >= 0 ? i - 1 : -1;
  }
  /** Subgoal atoms of the band's exits (to `targets` when given): the union over every path's guards. */
  subgoalsFor(map, targets = null) {
    const band = this.bandOfMap(map);
    const out = new Set();
    for (const e of this.x.exits[String(band)] ?? []) {
      if (targets && targets.size && !targets.has(e.target)) continue;
      for (const how of e.how) for (const a of how) out.add(a);
      if (e.talk) out.add('talk');
    }
    return [...out];
  }
  /** Items this map's band grants that a band AHEAD on the spine (from spine index `pos`) tests and nothing in
   *  between grants again. */
  kitFor(map, pos = this.spinePos.get(map)) {
    const band = this.bandOfMap(map);
    if (band === null || pos === undefined || pos < 0) return [];
    const ahead = this.x.spine.slice(pos + 1, pos + 41).map(([m]) => this.bandOfMap(m));
    const out = [];
    for (const [id, it] of Object.entries(this.x.items)) {
      if (!it.grant.includes(band)) continue;
      const firstNeed = ahead.findIndex((b) => b !== band && it.need.includes(b));
      if (firstNeed < 0) continue;
      if (ahead.slice(0, firstNeed).some((b) => b !== band && it.grant.includes(b))) continue; // granted again before it is tested
      out.push(Number(id));
    }
    return out.sort((a, b) => a - b);
  }
  /** The ladder row of serial `s`. */
  rowOfSerial(s) { return this.x.ladder.find((r) => r.serial === s) ?? null; }
  /** The smallest serial >= `from` whose first map is `map` (null: no row starts there). */
  serialOfMap(map, from = 0) {
    const r = this.x.ladder.filter((l) => l.map === map && l.serial >= from).sort((a, b) => a.serial - b.serial)[0];
    return r ? r.serial : null;
  }
  /** Bands among `bands` that grant item `id` / set bit `id` (static). */
  grantsIn(bands, id) { return bands.filter((b) => this.bandGrants.get(b)?.has(id)); }
  setsIn(bands, id) { return bands.filter((b) => this.bandSets.get(b)?.has(id)); }
}

function addTo(map, k, v) {
  let s = map.get(k);
  if (!s) { s = new Set(); map.set(k, s); }
  s.add(v);
}

// ---------------------------------------------------------------------------
// one map: the attempt ladder
// ---------------------------------------------------------------------------

/** A forward goal: a map change to one of `prefer` (or, without it, to a map not in `avoid`), holding `kit`. */
export function forwardGoal({ prefer = null, avoid = new Set(), kit = [], bits = [] } = {}) {
  const g = (sim) => {
    const f = sim.fieldNo();
    if (f === null || f === undefined || sim.home === null || f === sim.home) return false;
    if (prefer && prefer.size ? !prefer.has(f) : avoid.has(f)) return false;
    if (kit.length) { const s = sim.slots(); if (!kit.every((x) => s.includes(x))) return false; }
    if (bits.length && !bits.every((b) => sim.gs.getSwitchEvent(b) === 1)) return false;
    return true;
  };
  g.cutMaps = prefer && prefer.size ? prefer : null; // buildPlan cuts the plan at the step that shows one of them
  g.avoid = prefer && prefer.size ? null : avoid;
  g.describe = `${prefer && prefer.size ? `to ${[...prefer].join('|')}` : `to a new map (not ${[...avoid].join(',') || '-'})`}${kit.length ? ` holding ${kit.join(',')}` : ''}${bits.length ? ` with bits ${bits.join(',')}` : ''}`;
  return g;
}

const HARD_WALL = /^(refused:|seam:|choice-no-rows|verdict-seam|tick-budget)/;

/**
 * Name the wall of a stuck map: the deepest HARD refusal the search met (its frontier plan plays up to it), or a
 * PASS the store cannot make (SV3 on master, where op194 stores pass chars — HT fa9b3aa9): the only exits are PASS
 * scripts of items held / producible, and none of the pass chars their op208 tests (CheckPassChar @0x198b50) sits in
 * a slot the inventory shows (`pass-closed:no-pass-char`: CheckCntExistPassChar() = 0, no PASS button at all;
 * `pass-closed:char-not-stored`: buttons, but for other chars). Named only when the search saw every state
 * (`exhausted`) or when this band ships no op194 that adds a needed char — the detail lists where it is added.
 */
export function nameWall(facts, res) {
  const st = res?.stuck;
  if (!st) return null;
  const w = (st.walls ?? []).find((x) => HARD_WALL.test(x.why));
  if (w) {
    // the belt runs in the band of the BLOCK it stopped at (map 243 shows while 267014 runs: op142 267351)
    const band = Number.isInteger(w.block) ? Math.floor(w.block / 1000) : facts.bandOfMap(w.map);
    const talent = /talent/.test(w.why) ? { band, op142: facts.talentBlocks.get(band) ?? null } : null;
    return { why: w.why, map: w.map, block: w.block, depth: w.path.length, talent, refusal: w.refusal ?? null, frontier: st.frontier ?? null };
  }
  const n = st.needs;
  // (no plain tap exit and no exit behind an armed HUD Talk / Back script either — those are player routes too)
  if (n && !n.error && Array.isArray(n.viaPass) && n.pass && !(n.exits ?? []).length && !(n.viaHud ?? []).some((h) => h.exits.length)) {
    const reach = n.viaPass.filter((v) => v.held || v.producible);
    if (reach.length && !reach.some((v) => v.charStored)) {
      const band = Math.floor((n.band ?? 0) / 1000);
      const need = [...new Set(reach.flatMap((v) => v.needChars ?? []))].sort((a, b) => a - b);
      const addedHere = need.some((c) => [...(facts.passCharAdds.get(c) ?? [])].some((blk) => Math.floor(blk / 1000) === band));
      if (st.reason === 'exhausted' || !addedHere) {
        const shown = Math.min(2, n.pass.count);
        const where = need.length
          ? need.map((c) => `char ${c}: ${[...(facts.passCharAdds.get(c) ?? [])].sort((a, b) => a - b).slice(0, 8).join(',') || 'no op194 adds it'}`).join('; ')
          : 'none needed — no op208 in these PASS scripts, so ANY stored char shows the PASS button (CheckCntExistPassChar() > 0)';
        return {
          why: shown === 0 ? 'pass-closed:no-pass-char' : 'pass-closed:char-not-stored',
          map: st.map,
          block: st.block,
          detail: `the only exits are PASS scripts (${reach.map((v) => `item ${v.item} -> ${v.block} -> ${v.exits.join('/')}${v.needChars?.length ? ` (op208 char ${v.needChars.join('/')})` : ''}`).join('; ')}); this store shows ${shown} pass slot(s) [${n.pass.chars.slice(0, shown).join(',')}] (CheckCntExistPassChar() = ${n.pass.count}) — no shown slot holds a needed char. op194 adds (T SetSwitchPassChar @0x1a1680): ${where}; this band's op194 sites: ${JSON.stringify(facts.passCharSites.get(band) ?? [])}`,
        };
      }
    }
  }
  return null;
}

/** The tried twin attempt (same goal, no subgoal ordering) that already failed exhaustively or by a
 *  cutscene hop: its last pass saw every reachable state / crossed the spine target mid-drain, so the
 *  plain re-run cannot find more and is skipped. */
function twinHitFor(attempt, tried) {
  return attempt.twin ? tried.find((t) => t.attempt === attempt.twin && (t.reason === 'exhausted' || t.reason === 'cutscene-hop')) : null;
}

/** The forward context of one map: where the spine is, whether it is a direct exit or a ladder
 *  hop, and the kit/bits the attempt goals must conjoin. */
function forwardContext({ env, facts, start, visited, cursor, extra }) {
  const probe = makeRoot(env, start)();
  const map = probe.fieldNo();
  const held = probe.slots();
  const spine = facts.spineAt(map, cursor);
  // the spine is a target only when one of its next maps is a ChangeMap exit of this band (census exits): after map
  // 38 the spine continues at 45 by a ladder HOP (the episode menu, MC1 §6.4) that no player verb on map 38 reaches
  const direct = new Set((facts.x.exits[String(facts.bandOfMap(map))] ?? []).map((e) => e.target));
  const hop = spine.prefer.size > 0 && ![...spine.prefer].some((m) => direct.has(m));
  const prefer = hop ? new Set() : spine.prefer;
  const avoid = new Set([...visited].filter((m) => m !== map && !prefer.has(m)));
  const kit = facts.kitFor(map, spine.pos).filter((x) => held.includes(x) || facts.bandGrants.get(facts.bandOfMap(map))?.has(x));
  const needKit = [...new Set([...kit, ...(extra?.kit ?? [])])];
  const needBits = extra?.bits ?? [];
  return { probe, map, held, spine, direct, hop, prefer, avoid, kit, needKit, needBits };
}

/** The attempt ladder of a forward solve: the census subgoals order the search first (they cost
 *  nothing when the exit is plain), the plain search second; the kit (+ backtracking extras) is a
 *  goal conjunct; the spine target before any new map; the episode-menu rows last. `twin`: the
 *  attempt with the SAME goal and the subgoal ordering; when it ended 'exhausted' its last pass (an
 *  exhaustive BFS over every candidate) saw every reachable state, so the plain re-run cannot
 *  find more: skipped (see runForwardAttempts). */
function buildForwardAttempts({ facts, map, spine, prefer, avoid, needKit, needBits, extra }) {
  const attempts = [];
  const add = (name, goal, subgoals = null, stage = 'spine', twin = null, rows = false) => attempts.push({ name, goal, subgoals, stage, twin, rows });
  const kitAtoms = [...needKit.map((x) => `i${x}`), ...needBits.map((b) => `b${b}`)];
  if (prefer.size) {
    const sg = facts.subgoalsFor(map, prefer);
    if (needKit.length || needBits.length) {
      add('spine+kit+subgoals', forwardGoal({ prefer, kit: needKit, bits: needBits }), [...new Set([...sg, ...kitAtoms])]);
      add('spine+kit', forwardGoal({ prefer, kit: needKit, bits: needBits }), null, 'spine', 'spine+kit+subgoals');
    }
    if (!extra) {
      if (sg.length) add('spine+subgoals', forwardGoal({ prefer }), sg);
      add('spine', forwardGoal({ prefer }), null, 'spine', sg.length ? 'spine+subgoals' : null);
    }
  }
  if (!extra) {
    const sgAll = facts.subgoalsFor(map, null);
    if (sgAll.length) add('forward+subgoals', forwardGoal({ avoid }), sgAll, 'forward');
    add('forward', forwardGoal({ avoid }), null, 'forward', sgAll.length ? 'forward+subgoals' : null);
  } else if (!prefer.size) {
    add('forward+kit', forwardGoal({ avoid, kit: needKit, bits: needBits }), kitAtoms, 'forward');
  }
  if (!extra) {
    // LAST RESORT (J3): the episode-menu abandon — the mission-row tap
    // (EpisodeMenu::OnSpriteEnd_CheckClose -> IngameMain::StartGame @0x1c8e4c on THEATER, r1 = 1 @0x1d99ae;
    // only a row the menu LISTS now, GameSwitch::GetClearGoalState @0x1a3244, 2-bit pool at +0x31667).
    // Leaving by the menu abandons the map, so unlike the tap exits it needs no direct ChangeMap edge: the
    // goal is the spine target even across a HOP (map 30's cutscene terminus -> the epi-1 hub entry, whose
    // prologue lists the epi-1 row — no epi-0 play ever lists it). Rows run after every on-map attempt failed,
    // spine target first, and never past a named wall (the loop below breaks on 'rows' like on 'forward': a wall
    // IS the story's next step, not something to abandon past).
    const sgPrefer = spine.prefer.size ? facts.subgoalsFor(map, spine.prefer) : [];
    if (spine.prefer.size) add('spine+rows', forwardGoal({ prefer: spine.prefer, kit: needKit, bits: needBits }), [...new Set([...sgPrefer, ...kitAtoms])], 'rows', null, true);
    const sgAll = facts.subgoalsFor(map, null);
    add('forward+rows', forwardGoal({ avoid, kit: needKit, bits: needBits }), [...new Set([...sgAll, ...kitAtoms])], 'rows', null, true);
  }
  return attempts;
}

function hopTriedEntry(spine) {
  return { attempt: 'spine', goal: `to ${[...spine.prefer].join('|')}`, subgoals: [], solved: false, evals: 0, reason: 'skipped:spine-continues-by-a-hop (no spine target is an exit of this band)' };
}

function forwardTriedEntry(at, r) {
  return { attempt: at.name, goal: at.goal.describe, subgoals: at.subgoals ?? [], solved: r.solved, evals: r.stats?.evals ?? null, reason: r.solved ? null : (r.stuck?.reason ?? null) };
}

/** A named wall on the spine target IS the story's next step: no detour to another map is looked
 *  for (and no abandon past it: 'rows' breaks like 'forward'). */
function wallBreaks(at, prefer, worst, facts) {
  return (at.stage === 'forward' || at.stage === 'rows') && prefer.size > 0 && !!worst && !!nameWall(facts, worst);
}

/** Keep the most informative stuck result: one that names a wall beats one that does not. */
function moreInformativeWorst(r, worst) {
  return !worst || ((r.stuck?.walls?.length ?? 0) > (worst.stuck?.walls?.length ?? 0));
}

async function runForwardAttempts({ env, facts, solveMap, start, budget, log, fast, fc, attempts }) {
  const { map, spine, hop, prefer, needKit } = fc;
  const tried = [];
  if (hop) tried.push(hopTriedEntry(spine));
  let worst = null;
  for (const at of attempts) {
    if (wallBreaks(at, prefer, worst, facts)) break;
    const twinHit = twinHitFor(at, tried);
    if (twinHit) {
      tried.push({ attempt: at.name, goal: at.goal.describe, subgoals: [], solved: false, evals: 0, reason: `skipped:${at.twin}-${twinHit.reason}` });
      continue;
    }
    const r = await solveMap({ env, startState: start, goal: at.goal, subgoals: at.subgoals, budget, log, fast, rows: at.rows });
    tried.push(forwardTriedEntry(at, r));
    if (r.solved) return { map, spinePos: spine.pos, spineNext: [...spine.prefer], hop, res: r, attempt: at.name, tried, kit: needKit };
    if (moreInformativeWorst(r, worst)) worst = r;
  }
  return { map, spinePos: spine.pos, spineNext: [...spine.prefer], hop, res: worst, attempt: null, tried, kit: needKit, wall: nameWall(facts, worst) };
}

/**
 * Solve the map `start` shows, forward along the spine: kit + spine target, spine target, spine target with the
 * census subgoals, then any new map (plain, then with subgoals), and only after every on-map attempt failed the
 * episode-menu abandon (mission rows the device lists now — a story boundary, never a wall skip: rows are not
 * tried past a named wall). Returns `{ res, attempt, tried, wall }`.
 */
export async function solveForward({ env, facts, solveMap, start, visited = new Set(), cursor = -1, budget = {}, log = null, extra = null, fast = false }) {
  const fc = forwardContext({ env, facts, start, visited, cursor, extra });
  const attempts = buildForwardAttempts({ facts, map: fc.map, spine: fc.spine, prefer: fc.prefer, avoid: fc.avoid, needKit: fc.needKit, needBits: fc.needBits, extra });
  return runForwardAttempts({ env, facts, solveMap, start, budget, log, fast, fc, attempts });
}

// ---------------------------------------------------------------------------
// a segment: maps chained with the kit carried, backtracking by provenance
// ---------------------------------------------------------------------------

const mapStateKey = (cp) => (cp ? `${cp.fieldNo}|${cp.inv ? Array.from(cp.inv).join('.') : ''}|${Array.from(cp.gs.events).join('')}|${cp.gs.headSeq}` : null);

/** What a stuck map misses that an EARLIER map of the chain provides (items it grants, bits it sets). `isSet(b)`
 *  (optional) reads the stuck map's start store: a guard bit already set there is not missing. */
export function provenanceNeeds(facts, entry, chainBands, isSet = null) {
  const st = entry.res?.stuck;
  if (!st || !st.needs || st.needs.error) return { items: [], bits: [] };
  const map = entry.map;
  const band = facts.bandOfMap(map);
  const held = new Set(st.items ?? []);
  const guard = facts.subgoalsFor(map, null);
  const items = new Set();
  for (const a of guard) if (a[0] === 'i' && !held.has(Number(a.slice(1)))) items.add(Number(a.slice(1)));
  for (const x of st.needs.missingItems ?? []) if (facts.x.items[x]?.need.includes(band)) items.add(x);
  const bits = new Set();
  for (const a of guard) if (a[0] === 'b') { const b = Number(a.slice(1)); if (!facts.bandSets.get(band)?.has(b) && !(isSet && isSet(b))) bits.add(b); }
  for (const b of st.needs.unproducedBits ?? []) bits.add(b);
  return {
    items: [...items].filter((x) => facts.grantsIn(chainBands, x).length),
    bits: [...bits].filter((b) => facts.setsIn(chainBands, b).length),
  };
}

/**
 * Plan one segment from `startState` (a New Game row, or a carried mission-row start): solve map after map
 * forward, carry the kit, backtrack by provenance, stop on a named wall / a stuck map / a repeat / `maxMaps`.
 */
export async function planSegment({ env, facts, solveMap, chainPlan, startState, startCursor = -1, label = '', budget = {}, maxMaps = 14, maxBacktracks = 2, log = null, onMap = null, fast = false }) {
  const chain = []; // { start, cursor, map, spinePos, res, attempt, tried, kit }
  let start = startState;
  let cursor = startCursor;
  let exactMode = false;
  let backtracks = 0;
  const triedBacktracks = new Set(); // `${map}|${kit}|${bits}` re-solves already made in this segment
  const seen = new Set();
  let stopped = 'maxMaps';
  let last = null;
  const macroOf = () => chain.flatMap((c) => c.res.macro);
  while (chain.length < maxMaps) {
    const visited = new Set(chain.map((c) => c.map));
    let out = await solveForward({ env, facts, solveMap, start, visited, cursor, budget, log, fast });
    if (out.res?.solved && !exactMode) {
      // the joined plan, played continuously on ONE exact session from the segment start
      const ex = executePlan(env, startState, chainPlan([...chain.map((c) => c.res), out.res]));
      out.res.joinedVerified = ex.ok;
      if (!ex.ok) {
        exactMode = true;
        start = { prev: { startState, path: macroOf() } };
        out = await solveForward({ env, facts, solveMap, start, visited, cursor, budget, log, fast });
        if (out.res) out.res.exactChain = true;
      }
    }
    if (out.res?.solved) {
      const entry = { start, cursor, ...out };
      chain.push(entry);
      if (onMap) onMap(entry, chain.length - 1);
      if (out.spinePos >= 0) cursor = out.spinePos;
      const key = out.res.next.checkpoint ? mapStateKey(out.res.next.checkpoint) : `${out.map}>${out.res.toMap}|${macroOf().length}`;
      if (seen.has(key)) { stopped = 'cycle'; break; }
      seen.add(key);
      start = exactMode ? { prev: { startState, path: macroOf() } } : out.res.next;
      continue;
    }
    last = { start, cursor, ...out };
    if (out.wall) { stopped = 'wall'; break; }
    // stuck: is the missing piece something an earlier map of this segment grants / sets?
    if (backtracks < maxBacktracks && chain.length) {
      const chainBands = chain.map((c) => facts.bandOfMap(c.map));
      // the bits the stuck map's start already has are not missing (a census guard bit set earlier is no subgoal)
      let probe = null;
      try { probe = makeRoot(env, last.start)(); } catch { probe = null; }
      const need = provenanceNeeds(facts, last, chainBands, probe ? (b) => probe.gs.getSwitchEvent(b) === 1 : null);
      let fixed = false;
      for (let j = chain.length - 1; j >= 0 && !fixed && (need.items.length || need.bits.length); j -= 1) {
        const bj = facts.bandOfMap(chain[j].map);
        const kit = need.items.filter((x) => facts.bandGrants.get(bj)?.has(x));
        const bits = need.bits.filter((b) => facts.bandSets.get(bj)?.has(b));
        if (!kit.length && !bits.length) continue;
        const sig = `${chain[j].map}|${kit.join(',')}|${bits.join(',')}`;
        if (triedBacktracks.has(sig)) continue; // the same re-solve again cannot help
        triedBacktracks.add(sig);
        backtracks += 1;
        if (log) log(`  backtrack to map ${chain[j].map} for kit ${kit.join(',') || '-'} bits ${bits.join(',') || '-'}`);
        const redo = await solveForward({ env, facts, solveMap, start: chain[j].start, visited: new Set(chain.slice(0, j).map((c) => c.map)), cursor: chain[j].cursor, budget, log, fast, extra: { kit, bits } });
        if (redo.res?.solved) {
          const at = chain[j];
          chain.splice(j);
          const entry = { start: at.start, cursor: at.cursor, ...redo, backtrack: { kit, bits, for: last.map } };
          chain.push(entry);
          if (onMap) onMap(entry, chain.length - 1);
          cursor = redo.spinePos >= 0 ? redo.spinePos : at.cursor;
          start = exactMode ? { prev: { startState, path: macroOf() } } : redo.res.next;
          seen.clear();
          fixed = true;
        }
      }
      if (fixed) { last = null; continue; }
    }
    stopped = 'stuck';
    break;
  }
  const solved = chain.map((c) => c.res);
  const plan = solved.length ? chainPlan(solved) : null;
  // the store the segment ends on: the frontier of a wall (where the player stands), else the stuck map's start,
  // else the last solved map's end — the next segment's mission-row start runs on a copy of it
  let endSim = null;
  try {
    if (last?.wall?.frontier?.path) { endSim = makeRoot(env, last.start)(); endSim.applyPath(last.wall.frontier.path); } else if (last) endSim = makeRoot(env, last.start)(); else if (chain.length) endSim = makeRoot(env, start)();
  } catch { endSim = null; }
  return { label, chain, last, stopped, wall: last?.wall ?? null, plan, backtracks, endStore: endSim ? carryStore(endSim) : null };
}

/** The persistent store a sim stands on (flag store + hands), as a start for a mission-row entry. */
export function carryStore(sim) {
  const cp = sim.checkpoint();
  return { gs: cp.gs, inv: cp.inv, map: cp.fieldNo, block: cp.block };
}

/** JSON form of a carried store (typed arrays as base64), so a positional segment's plan can be replayed from the
 *  output file alone: `decodeStore(encodeStore(store))` restores the same flag store and hands. */
export function encodeStore(store) {
  const enc = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (ArrayBuffer.isView(v)) return { $ta: v.constructor.name, b64: Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') };
    if (Array.isArray(v)) return v.map(enc);
    const o = {};
    for (const [k, x] of Object.entries(v)) if (typeof x !== 'function') o[k] = enc(x);
    return o;
  };
  return { gs: enc(store.gs), inv: store.inv ? Array.from(store.inv) : null, map: store.map ?? null, block: store.block ?? null };
}
export function decodeStore(json) {
  const dec = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (typeof v.$ta === 'string' && typeof v.b64 === 'string') {
      const bytes = Buffer.from(v.b64, 'base64');
      const Ctor = globalThis[v.$ta];
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      return Ctor && Ctor.BYTES_PER_ELEMENT ? new Ctor(ab) : new Uint8Array(ab);
    }
    if (Array.isArray(v)) return v.map(dec);
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = dec(x);
    return o;
  };
  return { gs: dec(json.gs), inv: json.inv ? Uint8Array.from(json.inv) : null, map: json.map ?? null, block: json.block ?? null };
}

/** A mission-row start on a COPY of a carried store (never shared: each call builds a fresh gameSwitch). */
export function rowStartOnStore(env, rowStart, store) {
  if (!store) return rowStart;
  return {
    ...rowStart,
    gs: () => Sim.restoreStore(env, store.gs),
    inv: store.inv ?? null,
    label: `${rowStart.label} on the carried store of map ${store.map}`,
    carried: true,
  };
}

// ---------------------------------------------------------------------------
// the whole story: segments in ladder serial order
// ---------------------------------------------------------------------------

/**
 * New Game (serial 0) and, after every wall or stuck map, the next ladder serial on the carried store.
 * Returns `{ segments: [...] }`; each segment row of the table is `{ serial, row, positional, maps, wall/stuck }`.
 */
export async function planStory({ env, facts, solveMap, chainPlan, startFromRow, fromSerial = 0, toSerial = 93, maxSegments = 99, budget = {}, maxMaps = 14, log = null, onSegment = null, onMap = null, fast = false }) {
  const segments = [];
  let serial = fromSerial;
  let store = null;
  while (serial <= toSerial && segments.length < maxSegments) {
    const lr = facts.rowOfSerial(serial);
    if (!lr) break;
    const rowStart = startFromRow(env, lr.row);
    const positional = serial !== 0; // only serial 0 (row 111) is what a fresh save lists: New Game
    const carried = segments.length > 0 && !!store;
    const startState = carried ? rowStartOnStore(env, rowStart, store) : rowStart;
    const startCursor = facts.spineCursorOfRow(lr.row, lr.map);
    const seg = await planSegment({ env, facts, solveMap, chainPlan, startState, startCursor, label: `serial ${serial} (row ${lr.row})`, budget, maxMaps, log, onMap, fast });
    const out = { serial, row: lr.row, positional, carried, startLabel: startState.label, startStore: carried ? store : null, ...seg };
    segments.push(out);
    if (onSegment) onSegment(out);
    // the next segment: the serial after the last ladder row whose first map this segment reached
    let maxS = serial;
    for (const m of [...seg.chain.map((c) => c.map), ...(seg.last ? [seg.last.map] : [])]) {
      const s = facts.serialOfMap(m, serial);
      if (s !== null && s > maxS) maxS = s;
    }
    store = seg.endStore;
    serial = maxS + 1;
  }
  return { segments };
}
