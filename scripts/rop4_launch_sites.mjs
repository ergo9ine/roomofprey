#!/usr/bin/env node
// Scan the pack-4 scenario corpus for the launch/verdict op families and print
// the site census as JSON (consumed by scripts/build_rop4_extras.py ->
// .analysis/rop4/spec-minigames/evidence/launch-sites.json).
//
// Ops (EventMgr::onFunction @0x8add8 jump table; widths from src/game/rop4/opcode.js):
//   33 reqOn (149 sites)   34 minigame launch @0x8b814 (31)   38 QTE init @0x8b6e4 (125)
//   59 battleEnd (11)      60 battleStart (5)
// `evtFail`/`evtSucc` keep the ORIGINAL scanner's labelling: the first of the
// two trailing event bytes is `evtFail`, the second `evtSucc`.  The native
// polarity is the opposite (WIN selects the first byte): op34 WIN -> ev+0xf5
// (d8) @0x89880, op38 WIN -> QTE+0x5b (da) @0xc49d8.  See tests/rop4-verdicts,
// rop4-minigames.  The tags are kept (not "fixed") because tests pin them as
// the recon's wrong labels.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/packs/rop4/domain/scenario.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const NAMES = { 33: 'reqOn', 34: 'minigameLaunch', 38: 'qteInit', 59: 'battleEnd', 60: 'battleStart' };

const sites = [];
const banks = [
  ...[...scenario.byScene].map(([id, rec]) => ({ kind: 'scene', id, rec })),
  ...[...scenario.bySystem].map(([id, rec]) => ({ kind: 'bank', id, rec })),
];
for (const { kind, id, rec } of banks) {
  for (const ch of rec.functions.chunks) {
    if (!ch.hex) continue;
    let nodes;
    try { nodes = decodeRoP4Function(ch.hex, { mapId: id, chunkId: ch.id }); } catch { continue; }
    nodes.forEach((n, i) => {
      if (!NAMES[n.opcode]) return;
      const args = [...n.operands];
      const row = {
        op: n.opcode, name: NAMES[n.opcode], band: kind === 'scene' ? 'B' : 'C',
        scene: kind === 'scene' ? id : null, bank: kind === 'bank' ? id : null,
        asset: rec.assetId, chunk: ch.id, rec: i, offset: n.offset, args,
      };
      if (n.opcode === 34) {
        row.evtFail = args[2]; row.evtSucc = args[3];
        const e = rec.strings.entries.find((s) => s.id === args[1]);
        row.str = e ? e.text : null;
      } else if (n.opcode === 38) {
        row.kind = args[2]; row.evtFail = args[4]; row.evtSucc = args[5];
      }
      sites.push(row);
    });
  }
}
const totals = {};
for (const s of sites) totals[s.name] = (totals[s.name] || 0) + 1;
process.stdout.write(`${JSON.stringify({
  format: 'roomofprey4-launch-sites-v1',
  source: 'tests/fixtures/rop4-scenario/scenario.json (decodeRoP4Function)',
  note: 'evtFail/evtSucc = first/second trailing event byte (recon labels; native WIN selects the FIRST)',
  totals, sites,
}, null, 1)}\n`);
