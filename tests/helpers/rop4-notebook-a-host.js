/** Test harness of notebook agent A's pack-4 frames (Keyword 7, ProfileBase 5, CollectDetail 6): the frame host of rop4-notebook-host.js plus
 *  the CSV row seam (host.services.csvRows: room rows of csvrows4.js, keyword / profile / character rows of csvrows4-a.js, from the served
 *  content bundle) and the native seeds a scenario's `meta` carries (the current room cGVar+4, the flag cGVar+6).
 *  Scenarios: tools/rop-audit/rop4-notebook-a-cpu.py -> tests/fixtures/rop4-parity-notebook-a/. */
import fs from 'node:fs';
import path from 'node:path';

import { createFrameHost } from '../../src/ui/rop4/framehost.js';
import { createUiStrings } from '../../src/ui/rop4/uitext.js';
import { createCollectGame } from '../../src/game/rop4/collect4.js';
import { installNotebookA } from '../../src/game/rop4/notebook-a4.js';
import { createCsvRows } from '../../src/game/rop4/csvrows4.js';
import { createCsvRowsA } from '../../src/game/rop4/csvrows4-a.js';
import { loadRoP4Content } from '../../src/resources/rop4/catalogs4.js';
import { A_FACTORIES } from '../../src/ui/rop4/frames/collect-a-index.js';
import { B_FACTORIES } from '../../src/ui/rop4/frames/collect-b-index.js';
import { COLLECT_FACTORIES } from '../../src/ui/rop4/frames/collect-index.js';
import { FACTORIES } from './rop4-ui-host.js';
import { makeDevice } from './rop4-ui-fs.js';
import { nodeAssets, uiStringsDoc, ROOT } from './rop4-ui-assets.js';
import { lanesOf } from './rop4-notebook-host.js';
import { replayScenario } from './rop4-ui-host.js';

export const FIX_A = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-a');

let content = null;
export function contentBundle() {
  if (!content) content = loadRoP4Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8')));
  return content;
}

export function makeAHost(meta = {}, extra = {}) {
  const assets = nodeAssets();
  const dev = makeDevice({ cg: false, slots: [false, false, false] }, null, null);
  const lanes = lanesOf(meta.lanes);
  let host = null;
  const rows = { ...createCsvRows(contentBundle()), ...createCsvRowsA(contentBundle()) };
  const game = createCollectGame({ lanes, inGame: () => !!host && host.cGVar.f0a !== 0, log: (...e) => host?.request(...e) });
  installNotebookA(game, { rows, log: (...e) => host?.request(...e), inGame: () => !!host && host.cGVar.f0a !== 0 });
  if (extra.game) Object.assign(game, extra.game);
  const fsx = {
    ...dev.fs,
    loadCostumeData() {},
    saveCommonDGameData() { host.request('FS_SaveCommonDGameData', lanes.compPercent); },
    saveDataType(t) { host.request('FS_SaveDataType', t); },
  };
  host = createFrameHost({
    data: assets.uiData, sprites: assets.sprites, images: assets, strings: createUiStrings(uiStringsDoc()),
    factories: { ...FACTORIES, ...COLLECT_FACTORIES, ...A_FACTORIES, ...B_FACTORIES, ...(extra.factories ?? {}) },
    services: { fs: fsx, game, csv: dev.csv, csvRows: rows, ...(extra.services ?? {}) },
  });
  dev.attach(host);
  host.device = dev;
  host.collect = game;
  // GameData cells of the scenario (the oracle writes them at gd + offset): 0 = the hero, 2 = the in-game character bank (3 bytes)
  for (const [k, v] of Object.entries(meta.gd ?? {})) {
    const bytes = Array.isArray(v) ? v : [v];
    if (Number(k) === 0) game.gd.hero = bytes[0];
    else if (Number(k) === 2) for (let i = 0; i < 3; i += 1) game.gd.charSwitch[i] = bytes[i] ?? 0;
    else throw new RangeError(`rop4 notebook-a host: gd+${k} is not modelled`);
  }
  if (meta.room !== undefined) host.cGVar.f4 = meta.room;
  if (meta.flagB !== undefined) host.cGVar.f6 = meta.flagB;
  host.boot();
  return host;
}

/** Fixture documents `frames-<prefix>*.json` of the A fixture directory. */
export function fixturesA(prefix) {
  if (!fs.existsSync(FIX_A)) throw new Error('no tests/fixtures/rop4-parity-notebook-a: run tools/rop-audit/rop4-notebook-a-cpu.py');
  return fs.readdirSync(FIX_A).filter((f) => f.startsWith(`frames-${prefix}`) && f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(FIX_A, f), 'utf8')));
}

export const reportBad = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 700), want: JSON.stringify(b.want).slice(0, 300) }));

export function replayA(doc, extra) {
  return replayScenario(doc, makeAHost(doc.meta, extra), { checkUi: true });
}
