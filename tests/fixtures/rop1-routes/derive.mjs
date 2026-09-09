/** Minimal pack-1 static reachability deriver (analysis-only, static).
 *
 * Run: node tests/fixtures/rop1-routes/derive.mjs [--only=11,12]
 *
 * For each advisory ending this prints the terminal site, the FIRST gate
 * (the dominating preds of the op54 func reference), and every producer of
 * each first-gate need across ALL mechanisms (op55/59/53/58/56/23/24/22,
 * select answers, catalog mix/disasm, minigame latches, starter inventory).
 * Verdict per ending: DEAD (a first-gate need with zero producers) or
 * STILL-UNPROVEN (every need has >= 1 producer). It never prints
 * "reachable": writer-present is NOT gate-satisfiable.
 *
 * This is deliberately NOT a beam search: packs 2/3's cold-replay corpora
 * are a bigger deliverable than this job needs. The question here is only
 * whether any of the eight advisory endings is already dead at its first
 * gate, so the next freeze round stops chasing ghosts.
 */
import { loadWorld, endingSites, needsOfFunc, producersOf, itemGranters, starterInventory, refsToFunc } from './lib.mjs';

const ADVISORY = [4, 6, 7, 9, 10, 11, 12, 13];

const arg = (name, dflt) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : dflt;
};

const world = loadWorld();
const sites = endingSites(world);
const starter = starterInventory();

const fmtNeed = (n) => {
  const where = n.condChunk !== undefined && n.condChunk !== null ? ` c${n.condChunk}` : '';
  const play = ['cursor', 'useitemArm', 'clear', 'trigger', 'usechar'].includes(n.kind) ? ' [player-state]' : '';
  let s;
  switch (n.kind) {
    case 'quest': s = `quest${n.id}==${n.value}${where}`; break;
    case 'event': s = `event${n.id}${where}`; break;
    case 'under': s = `under${n.id}${where}`; break;
    case 'item': s = `item${n.id}${where}`; break;
    case 'useitemArm': s = `arm-item${n.id}${where}`; break;
    case 'cursor': s = `cursor==${n.value}${where}`; break;
    case 'clear': s = `clearCount>=${n.value}${where}`; break;
    case 'trigger': s = `trigger==${n.value}${where}`; break;
    case 'usechar': s = `useData[2]==${n.value}${where}`; break;
    case 'char': s = `char${n.id}==${n.value}${where}`; break;
    case 'timer': s = `timer-armed${where}`; break;
    default: s = `${n.kind}${where}`;
  }
  return s + play;
};

/** Needs satisfiable by player action alone (no script writer required):
 *  cursor arming, item arming, second-cycle clearCount, inspect trigger,
 *  character transfer. Only bank-written kinds can kill a ladder. */
const WRITABLE_KINDS = new Set(['event', 'under', 'quest', 'char', 'keyword', 'item', 'timer']);

const fmtProd = (p) => {
  if (p.op === 'mix' || p.op === 'disasm' || p.op === 'minigame' || p.op === 'timeout') return `[${p.mechanism}]`;
  const disp = (p.dispatch ?? []).map((d) => d.kind + (d.ev ?? d.slot ?? '')).join('/') || 'cascade-only';
  return `M${p.scene}/F${p.funcChunk} c${p.condChunk} [${disp}] (${p.mechanism})`;
};

if (process.argv[1] && import.meta.url.endsWith('derive.mjs')) {
  const only = String(arg('only', ADVISORY.join(','))).split(',').map(Number);
  console.log(`starter inventory: [${starter.join(',')}] (empty: no starter items)`);
  for (const id of only) {
    const site = (sites.get(id) ?? [])[0];
    if (!site) { console.log(`E${id}: NO SITE`); continue; }
    const refs = refsToFunc(world).get(site.scene)?.get(site.funcChunk) ?? [];
    const needs = needsOfFunc(world, site.scene, site.funcChunk);
    console.log(`E${id}: site M${site.scene}/F${site.funcChunk}@${site.byteOffset} refs=${refs.length} refchunk=${refs.map((r) => r.condChunk).join(',')}`);
    let dead = false;
    for (const n of needs) {
      const prods = producersOf(world, n);
      const extra = n.kind === 'item' ? ` granters=[${itemGranters(world, n.id).join(' | ') || 'ZERO'}]` : '';
      console.log(`   gate ${fmtNeed(n)} -> ${prods.length} producer(s)${extra}`);
      for (const p of prods.slice(0, 6)) console.log(`      - ${fmtProd(p)}`);
      if (prods.length > 6) console.log(`      - ... +${prods.length - 6} more`);
      if (prods.length === 0 && WRITABLE_KINDS.has(n.kind)) dead = true;
    }
    console.log(`   => ${dead ? 'DEAD' : 'STILL-UNPROVEN'}`);
  }
}
