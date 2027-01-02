/** Test harness: a frame host over the node assets with the ported frame factories, driven by an oracle script. */
import { createFrameHost } from '../../src/packs/rop4/presentation/ui/frame-controller.js';
import { createTitleFrame } from '../../src/packs/rop4/presentation/ui/frames/title.js';
import { createMenuFrame } from '../../src/packs/rop4/presentation/ui/frames/menu.js';
import { createGameStart } from '../../src/packs/rop4/presentation/ui/frames/game-start.js';
import { createNewLoad } from '../../src/packs/rop4/presentation/ui/frames/new-load.js';
import { createHelp } from '../../src/packs/rop4/presentation/ui/frames/help.js';
import { createOption } from '../../src/packs/rop4/presentation/ui/frames/option.js';
import { createSelSaveSlot } from '../../src/packs/rop4/presentation/ui/frames/save-slot-select.js';
import { makeDevice } from './rop4-ui-fs.js';
import { nodeAssets, uiStringsDoc } from './rop4-ui-assets.js';
import { createUiStrings } from '../../src/packs/rop4/presentation/ui/ui-text.js';

export const FACTORIES = { 0: createMenuFrame, 1: createTitleFrame, 10: createGameStart, 11: createNewLoad, 12: createNewLoad, 25: createHelp, 27: createOption, 28: createSelSaveSlot };

export function makeHost(extra = {}) {
  const assets = nodeAssets();
  const meta = extra.meta ?? null;
  const device = makeDevice(meta?.fs ?? { cg: false, slots: [false, false, false] }, meta?.game ?? null, meta?.csv ?? null);
  const host = createFrameHost({
    data: assets.uiData, sprites: assets.sprites, images: assets, strings: createUiStrings(uiStringsDoc()), factories: { ...FACTORIES, ...(extra.factories ?? {}) },
    services: { fs: device.fs, game: device.game, csv: device.csv, ...(extra.services ?? {}) },
    patchPolicy: extra.patchPolicy ?? null,
  });
  device.attach(host);
  host.device = device;
  host.boot();
  return host;
}

/** First difference of two JSON-able lists as { at, got, want } (or the length mismatch). */
export function firstDiff(got, want) {
  const n = Math.max(got?.length ?? 0, want?.length ?? 0);
  for (let i = 0; i < n; i += 1) {
    if (JSON.stringify(got?.[i]) !== JSON.stringify(want?.[i])) return { at: i, got: got?.[i], want: want?.[i], gotLen: got?.length, wantLen: want?.length };
  }
  return null;
}

const clsName = (host) => (host.frame ? host.frame.constructor.name : null);

/** The same session setup the oracle scripts use (tools/rop-audit/rop4-ui-frames-cpu.py `at_menu`). */
export function applyStart(host, meta) {
  if (meta?.start === 'menu') {
    host.step(); host.step();
    host.changeFrame(1, 0);
    host.takeRequests();
    host.sound.bgm = meta.bgm ? 1 : 0;
    if (meta.slide === false) host.options[10] = 0; // cVar[0x1c]
    for (const [i, v] of Object.entries(meta.opts ?? {})) host.options[Number(i)] = v; // the stored option record
    if (meta.inGame) host.cGVar.f0a = 1; // a GameFrame is alive (cGVar[0xa])
  } else if (meta?.start === 'gamestart') {
    host.step(); host.step();
    if (meta.slide === false) host.options[10] = 0; // cVar[0x1c]
    host.changeFrame(1, 10);
    host.takeRequests();
  }
}

/** Replays an oracle scenario ({meta, trace}) against the host; returns the first mismatches. */
export function replayScenario(doc, host, { checkUi = true } = {}) {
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
      else if (kind === 'patch') host.frame.patchResult(a);
      // 'csv': the oracle loads its CSV tables (the port's seam is always loaded)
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
      if (checkUi && host.frame && prevUi) {
        const ui = JSON.parse(JSON.stringify(host.frame.ui.state()));
        if (JSON.stringify(ui) !== JSON.stringify(prevUi)) bad.push({ step: n, what: 'ui', got: firstDiff(ui.comps, prevUi.comps) ?? { scene: ui.scene, want: prevUi.scene }, want: null });
      }
    }
    if (bad.length >= 3) return bad;
  }
  return bad;
}
