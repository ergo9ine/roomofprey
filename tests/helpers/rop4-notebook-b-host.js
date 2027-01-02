/** Test harness of agent B's pack-4 frames (MiniMap 15, Timeline 14, ColEnd 8, Mission 9): the frame host of rop4-notebook-host.js plus the
 *  CSV row seam (host.services.csvRows, from the served content bundle) and the native seeds a scenario's `meta` carries (the current room
 *  cGVar+4, GameData cells). Scenarios: tools/rop-audit/rop4-notebook-b-cpu.py -> tests/fixtures/rop4-parity-notebook-b/. */
import fs from 'node:fs';
import path from 'node:path';

import { createFrameHost } from '../../src/packs/rop4/presentation/ui/frame-controller.js';
import { createUiStrings } from '../../src/packs/rop4/presentation/ui/ui-text.js';
import { createCollectGame } from '../../src/packs/rop4/application/collection.js';
import { createCsvRows } from '../../src/packs/rop4/domain/csv-rows.js';
import { loadRoP4Content } from '../../src/packs/rop4/domain/data/catalogs.js';
import { B_FACTORIES, COLLECT_FACTORIES } from '../../src/packs/rop4/presentation/ui/frames/collection-registry.js';
import { FACTORIES } from './rop4-ui-host.js';
import { makeDevice } from './rop4-ui-fs.js';
import { nodeAssets, uiStringsDoc, ROOT } from './rop4-ui-assets.js';
import { lanesOf } from './rop4-notebook-host.js';
import { applyStart, firstDiff } from './rop4-ui-host.js';

export const FIX_B = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-b');

let content = null;
export function contentBundle() {
  if (!content) content = loadRoP4Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8')));
  return content;
}

/** GameData cells of a scenario's meta.gd ({ '0x187e': v, ... } as the oracle writes them at gd + offset). */
export function applyGd(game, spec = {}) {
  for (const [k, v] of Object.entries(spec)) {
    const off = Number(k);
    const val = Array.isArray(v) ? v : [v];
    if (off === 0x187e) game.gd.saveByte4 = val[0];
    else if (off === 0x187c) game.gd.timelineSel = { col: val[0], row: val[1] ?? 0 };
    else if (off === 0x58) { for (let i = 0; i < val.length; i += 1) game.gd.timeSwitches[i] = val[i]; }
    else if (off === 0x16b8) { for (let i = 0; i + 1 < val.length; i += 2) game.gd.timeLine[i >> 1] = ((val[i] | (val[i + 1] << 8)) << 16) >> 16; }
    else throw new RangeError(`rop4 notebook-b host: gd+0x${off.toString(16)} is not modelled`);
  }
}

export function makeBHost(meta = {}, extra = {}) {
  const assets = nodeAssets();
  const dev = makeDevice({ cg: false, slots: [false, false, false] }, null, null);
  const lanes = lanesOf(meta.lanes);
  let host = null;
  const game = createCollectGame({ lanes, inGame: () => !!host && host.cGVar.f0a !== 0, log: (...e) => host?.request(...e) });
  applyGd(game, meta.gd);
  if (meta.inGame || meta.stubGame) { // the oracle stubs GameFrame::PlayTimePause / CheckAndPlaySound and logs them as requests
    game.playTimePause = (b) => host.request('PlayTimePause', b ? 1 : 0);
    game.checkAndPlaySound = () => host.request('CheckAndPlaySound');
  }
  if (extra.game) Object.assign(game, extra.game);
  const fsx = {
    ...dev.fs,
    loadCostumeData() {},
    saveCommonDGameData() { host.request('FS_SaveCommonDGameData', lanes.compPercent); },
    saveDataType(t) { host.request('FS_SaveDataType', t); },
  };
  host = createFrameHost({
    data: assets.uiData, sprites: assets.sprites, images: assets, strings: createUiStrings(uiStringsDoc()),
    factories: { ...FACTORIES, ...COLLECT_FACTORIES, ...B_FACTORIES, ...(extra.factories ?? {}) },
    services: { fs: fsx, game, csv: dev.csv, csvRows: createCsvRows(contentBundle()), ...(extra.services ?? {}) },
  });
  dev.attach(host);
  host.device = dev;
  host.collect = game;
  if (meta.room !== undefined) host.cGVar.f4 = meta.room;
  host.boot();
  return host;
}

/** Fixture documents `frames-<prefix>*.json` of the B fixture directory. */
export function fixturesB(prefix) {
  assertDir();
  return fs.readdirSync(FIX_B).filter((f) => f.startsWith(`frames-${prefix}`) && f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(FIX_B, f), 'utf8')));
}

function assertDir() {
  if (!fs.existsSync(FIX_B)) throw new Error('no tests/fixtures/rop4-parity-notebook-b: run tools/rop-audit/rop4-notebook-b-cpu.py');
}

export const reportBad = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 700), want: JSON.stringify(b.want).slice(0, 300) }));

const clsName = (host) => (host.frame ? host.frame.constructor.name : null);

/**
 * Replays an oracle scenario ({meta, trace}) frame by frame (tests/helpers/rop4-ui-host.js replayScenario, plus the inputs of this
 * file's scenarios: `pause` / `resume` = GameImpl::pause() / resume() @0x97abc / @0x97af8 -> the frame's vtable +0x58 / +0x5c).
 * Returns the first mismatches ({ step, what, got, want }).
 */
export function replayB(doc, extra) {
  const host = makeBHost(doc.meta, extra);
  const bad = [];
  let prevDraws = null;
  let prevUi = null;
  applyStart(host, { ...doc.meta, inGame: false });
  if (doc.meta.inGame) host.cGVar.f0a = 1; // cGVar[0xa]: set by the oracle's setup after the boot steps
  for (const [n, ent] of doc.trace.entries()) {
    if (ent.in) {
      const [kind, a, b] = ent.in;
      if (kind === 'press' || kind === 'drag' || kind === 'release') host.pointer(kind, a, b);
      else if (kind === 'key') host.key(a, b);
      else if (kind === 'change') host.changeFrame(a, b);
      else if (kind === 'pause') host.frame?.pause();
      else if (kind === 'resume') host.frame?.resume();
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
      if (clsName(host) !== ent.c && !(ent.c === null && clsName(host) === null)) bad.push({ step: n, what: 'class', got: clsName(host), want: ent.c });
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
