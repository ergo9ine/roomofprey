/** Test harness of agent C's pack-4 frames (the costume pages 16..19): the frame host of rop4-notebook-host.js plus the costume CSV
 *  (host.services.costumeRows, from the served content bundle) and the GameData costume banks a scenario's `meta.gd` carries (the
 *  oracle writes them at gd + offset: 0x1802 have bits, 0x2c equip bank, 0x8 event bank, 0x187f mode flags).
 *  Scenarios: tools/rop-audit/rop4-notebook-c-cpu.py -> tests/fixtures/rop4-parity-notebook-c/. */
import fs from 'node:fs';
import path from 'node:path';

import { createFrameHost } from '../../src/packs/rop4/presentation/ui/frame-controller.js';
import { createUiStrings } from '../../src/packs/rop4/presentation/ui/ui-text.js';
import { createCollectGame } from '../../src/packs/rop4/application/collection.js';
import { createCostumeRows } from '../../src/packs/rop4/domain/costume-rows.js';
import { loadRoP4Content } from '../../src/packs/rop4/domain/data/catalogs.js';
import { C_FACTORIES, COLLECT_FACTORIES } from '../../src/packs/rop4/presentation/ui/frames/collection-registry.js';
import { FACTORIES, firstDiff, applyStart } from './rop4-ui-host.js';
import { makeDevice } from './rop4-ui-fs.js';
import { nodeAssets, uiStringsDoc, ROOT } from './rop4-ui-assets.js';
import { lanesOf } from './rop4-notebook-host.js';

export const FIX_C = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-c');

let content = null;
export function contentBundle() {
  if (!content) content = loadRoP4Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8')));
  return content;
}

/** GameData bytes of a scenario's meta.gd ({ '0x1802': [...] } at gd + offset) into the costume banks of the collect game. */
export function applyGd(game, spec = {}) {
  for (const [k, v] of Object.entries(spec)) {
    const off = Number(k);
    const bytes = Array.isArray(v) ? v : [v];
    const into = (arr, base) => { for (let i = 0; i < bytes.length; i += 1) arr[off - base + i] = bytes[i]; };
    if (off === 0x1802) into(game.gd.have, 0x1802);
    else if (off === 0x2) into(game.gd.charSwitch, 0x2); // the in-game character switches (GetSwitchChar @0x90244)
    else if (off === 0x0) game.gd.hero = bytes[0]; // gd[0] the hero byte
    else if (off === 0x2c) into(game.gd.equip, 0x2c);
    else if (off === 0x8) into(game.gd.eventCostume, 0x8);
    else if (off === 0x187f) into(game.gd.eventCostumeFlag, 0x187f);
    else throw new RangeError(`rop4 notebook-c host: gd+0x${off.toString(16)} is not modelled`);
  }
}

export function makeCHost(meta = {}, extra = {}) {
  const assets = nodeAssets();
  const dev = makeDevice({ cg: false, slots: [false, false, false] }, null, null);
  const lanes = lanesOf(meta.lanes);
  let host = null;
  const game = createCollectGame({ lanes, inGame: () => !!host && host.cGVar.f0a !== 0, log: (...e) => host?.request(...e) });
  applyGd(game, meta.gd);
  if (extra.game) Object.assign(game, extra.game);
  const fsx = {
    ...dev.fs,
    loadCostumeData() {},
    saveCommonDGameData() { host.request('FS_SaveCommonDGameData', lanes.compPercent); },
    saveDataType(t) { host.request('FS_SaveDataType', t); },
  };
  host = createFrameHost({
    data: assets.uiData, sprites: assets.sprites, images: assets, strings: createUiStrings(uiStringsDoc()),
    factories: { ...FACTORIES, ...COLLECT_FACTORIES, ...C_FACTORIES, ...(extra.factories ?? {}) },
    services: { fs: fsx, game, csv: dev.csv, costumeRows: createCostumeRows(contentBundle()), ...(extra.services ?? {}) },
  });
  dev.attach(host);
  host.device = dev;
  host.collect = game;
  // the retired shop's requests (Network_setCashItem is the page's own call; Network_Connect is the host's)
  host.network.setCashItem = (v) => host.request('Network_setCashItem', v);
  host.boot();
  return host;
}

/** Fixture documents `frames-<prefix>*.json` of the C fixture directory. */
export function fixturesC(prefix) {
  if (!fs.existsSync(FIX_C)) throw new Error('no tests/fixtures/rop4-parity-notebook-c: run tools/rop-audit/rop4-notebook-c-cpu.py');
  return fs.readdirSync(FIX_C).filter((f) => f.startsWith(`frames-${prefix}`) && f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(FIX_C, f), 'utf8')));
}

export const reportBad = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 700), want: JSON.stringify(b.want).slice(0, 300) }));

const clsName = (host) => (host.frame ? host.frame.constructor.name : null);

/** replayScenario of rop4-ui-host.js plus the inputs `buystate` (the shop answers), `menusel` (the menu row) and `buyopen` (cVar+8 + ChangeFrame(2, 0x13)). */
export function replayC(doc, extra) {
  const host = makeCHost(doc.meta, extra);
  const bad = [];
  let prevDraws = null;
  let prevUi = null;
  applyStart(host, doc.meta);
  for (const [n, ent] of doc.trace.entries()) {
    if (ent.in) {
      const [kind, a, b] = ent.in;
      if (kind === 'press' || kind === 'drag' || kind === 'release') host.pointer(kind, a, b);
      else if (kind === 'key') host.key(a, b);
      else if (kind === 'change') host.changeFrame(a, b);
      else if (kind === 'buystate') { host.frame.setPopupFlag(true); host.frame.setBuyPopupState(a); } // the shop's answer
      else if (kind === 'neterror') host.frame.networkError(); // Network_Error of the retired shop
      else if (kind === 'quiet') { // frames stepped without a record: requests stay queued for the next recorded step, like the oracle (which only take_reqs per recorded entry)
        for (let i = 0; i < a; i += 1) host.step();
        continue;
      }
      else if (kind === 'f7d') host.cGVar.f7d = a;
      else if (kind === 'menusel') host.frame.rowSel = a; // the MenuFrame's selected row [+0x7b]
      else if (kind === 'netstamp') host.frame.connectAt = host.now(); // what Network_NetCon leaves in [net+0xa0] (the oracle stamps it at this point)
      else if (kind === 'buyopen') { host.cVar.c8 = a; host.changeFrame(2, 0x13); } // cVar+8 = who opens the purchase page
      const got = host.takeRequests();
      const want = ent.r ?? [];
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push({ step: n, what: `input ${ent.in.join(',')} requests`, got, want });
    } else {
      const draws = host.step();
      const reqs = host.takeRequests();
      if (ent.d) prevDraws = ent.d;
      if (ent.u) prevUi = ent.u;
      const gotDraws = JSON.parse(JSON.stringify(draws));
      if (JSON.stringify(gotDraws) !== JSON.stringify(prevDraws)) bad.push({ step: n, what: 'draws', got: firstDiff(gotDraws, prevDraws), want: null });
      if (clsName(host) !== ent.c) bad.push({ step: n, what: 'class', got: clsName(host), want: ent.c });
      if (JSON.stringify(reqs) !== JSON.stringify(ent.r ?? [])) bad.push({ step: n, what: 'requests', got: reqs, want: ent.r ?? [] });
      if (host.frame && prevUi) {
        const ui = JSON.parse(JSON.stringify(host.frame.ui.state()));
        if (JSON.stringify(ui) !== JSON.stringify(prevUi)) bad.push({ step: n, what: 'ui', got: firstDiff(ui.comps, prevUi.comps) ?? { scene: ui.scene, want: prevUi.scene }, want: null });
      }
    }
    if (bad.length >= 3) return bad;
  }
  return bad;
}
