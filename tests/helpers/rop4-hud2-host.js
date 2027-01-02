/** Replay harness of the in-game HUD parts of tools/rop-audit/rop4-ui-hud2-cpu.py (stopwatch, held item + hand / item switch, collect
 *  popup, quick-save hold) against src/ui/rop4/frames/gamehud.js. The seam answers from the oracle scenario's recorded inputs (the stopwatch
 *  state, the use char, the CSV strings); the cursor cells evolve through the PORT's own functions (src/game/rop4/cursortype4.js), so the
 *  recorded native cells after every input are a real comparison. */
import fs from 'node:fs';
import path from 'node:path';

import { createFrameHost, BaseFrame } from '../../src/packs/rop4/presentation/ui/frame-controller.js';
import { createGameHud } from '../../src/packs/rop4/presentation/ui/frames/game-hud.js';
import { isItemCursor4, changeCursor4, changeHandCursor4 } from '../../src/packs/rop4/domain/cursor-type.js';
import { createUiStrings } from '../../src/packs/rop4/presentation/ui/ui-text.js';
import { nodeAssets, uiStringsDoc, ROOT } from './rop4-ui-assets.js';
import { firstDiff } from './rop4-ui-host.js';

const hexBytes = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui');
let stringsDoc = null;
const csvStrings = () => (stringsDoc ??= JSON.parse(fs.readFileSync(path.join(FIX, 'hud2-strings.json'), 'utf8')));

class Inert extends BaseFrame {}

export function makeHud2Host(meta) {
  const assets = nodeAssets();
  const factories = new Proxy({ 2: createGameHud }, { get: (t, k) => t[k] ?? ((h, id) => new Inert(h, Number(id))) });
  const host = createFrameHost({
    data: assets.uiData, sprites: assets.sprites, images: assets, strings: createUiStrings(uiStringsDoc()), factories,
  });
  host.options[10] = meta.opt10 ?? 1;
  host.cVar.announceGame = false;
  const gdBytes = new Map(Object.entries(meta.gd ?? {}).map(([k, v]) => [Number(k), v]));
  const cG = new Map(Object.entries(meta.cG ?? {}).map(([k, v]) => [Number(k), v]));
  const s0 = meta.s0;
  const live = {
    s: { ...s0 },
    cursor: { type: s0.ctype, item: s0.item, show: s0.curShow !== 0, footPrev: s0.fprev },
    useChar: s0.useChar,
  };
  const strs = csvStrings();
  host.live = live;
  host.efont.fcolor = 0x948b7f; // the EFont globals the shipped HUD inherits (the popup's second line draws with them)
  host.efont.bcolor = 0x222222;
  host.gf = {
    cGByte: (o) => cG.get(o) ?? 0,
    cGSet: (o, v) => { cG.set(o, v & 0xff); },
    gd: (o) => (o === 0 ? live.s.heroChar : o === 0x1855 ? live.useChar : (gdBytes.get(o) ?? 0)),
    gdSet: (o, v) => { if (o === 0x1855) live.useChar = ((v & 0xff) ^ 0x80) - 0x80; else gdBytes.set(o, v & 0xff); },
    cursor: {
      isItemCursor: () => isItemCursor4(live.cursor),
      itemIdx: () => live.cursor.item,
      setShow() {}, checkObject() {},
      changeCursor: (dir) => changeCursor4(live.cursor, dir),
      changeHandCursor: () => changeHandCursor4(live.cursor),
    },
    timerPause() {}, insTimerPause() {}, allTimerPause() {},
    camera: () => meta.camera ?? { x: 18, y: 0, w: 324, h: 240 },
    isHero: () => live.useChar === live.s.heroChar,
    haveItem: () => live.s.have !== 0,
    miniMapGate: () => 1,
    setMissionSwitch(i, v) { host.request('SetMissionSwitch', i, v); },
    playGameBgMusic: () => (meta.bgm ?? 6),
    stopSound: () => host.stopSound(),
    checkAndDoEvent(a, b) { host.request('CheckAndDoEvent', a, b); },
    timerHud: () => ({ limit: live.s.limit, show: live.s.show !== 0, remain: live.s.remain }),
    useCharName: () => hexBytes(meta.charNames[live.useChar]),
    skipping: () => live.skip === 1,
    collectStrings(kind, id) {
      switch (kind) {
        case 0: return { name: hexBytes(strs.items[id]) };
        case 1: return { char: hexBytes(strs.chars[Math.trunc(id / 10)]), profile: hexBytes(strs.profiles[id]) };
        case 2: return { name: hexBytes(strs.keywords[id]) };
        case 3: return { name: hexBytes(strs.chars[id]) };
        default: return { name: hexBytes(strs.missions[id]) };
      }
    },
  };
  host.boot();
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  host.hud = host.frame;
  host.hud.setGFState(3);
  host.takeRequests();
  for (const sp of meta.setup ?? []) applySpec(host, sp);
  return host;
}

/** A recorded scenario action (collect / skip / delivery UI / GF state) applied to the port. */
export function applySpec(host, sp) {
  const hud = host.hud;
  switch (sp.op) {
    case 'collect': hud.collect.set(sp.kind, sp.id); break;
    case 'deliveryUI': hud.setDeliveryUI(); break;
    case 'state': hud.setGFState(sp.state); break;
    case 'skip': break; // the seam reads it from the recorded cells
    default: throw new Error(`hud2 spec ${sp.op}`);
  }
}

const compState = (ui) => ui.comps.map((c, i) => [i, ...c]).filter(([i]) => i >= 5);

/** The channel cells the oracle reads ([+0xac..+0xb4] and [+0xbc..+0xc4]) in the port's terms. */
export function collectCells(hud) {
  const out = [];
  for (const c of hud.collect.ch) out.push(c.active, c.cls, 0, c.action & 0xff, c.counter & 0xff, c.f1, c.textCtr, c.idx, c.count);
  return out;
}

export function cells(h) {
  return { gf: h.state, press: h.pressed, lock: h.lock, hold: h.hold, quit: h.quit, qhold: ((h.qhold & 0xffff) ^ 0x8000) - 0x8000, deliv: h.delivery, cp: collectCells(h) };
}

const seamOf = (live) => ({
  isItem: isItemCursor4(live.cursor) ? 1 : 0, item: live.cursor.item, ctype: live.cursor.type, useChar: live.useChar,
});

/** Replays a scenario against the host; returns the first mismatches. */
export function replayHud2(doc, host) {
  const bad = [];
  let prevDraws = null;
  const live = host.live;
  const live0 = live.s;
  for (const [n, ent] of doc.trace.entries()) {
    if (ent.call !== undefined) {
      if (ent.call.op === 'skip') live.skip = 1; // EventMgr +0x7c5 for the next frame (the shipped EventMgr clears it again afterwards)
      else applySpec(host, ent.call);
    }
    if (ent.in || ent.call !== undefined) {
      if (ent.in) host.pointer(...ent.in);
      const got = host.takeRequests();
      const want = ent.r ?? [];
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push({ step: n, what: 'input requests', got, want });
      if (ent.k) {
        const k = cells(host.hud);
        if (JSON.stringify(k) !== JSON.stringify(ent.k)) bad.push({ step: n, what: 'cells', got: k, want: ent.k });
      }
      if (ent.u) {
        const gotU = compState(JSON.parse(JSON.stringify(host.hud.ui.state())));
        if (JSON.stringify(gotU) !== JSON.stringify(compState(ent.u))) bad.push({ step: n, what: 'ui', got: firstDiff(gotU, compState(ent.u)), want: null });
      }
      if (ent.s) {
        // the cursor cells came from the port's own transitions (this is the comparison); the rest is the recorded environment
        const got = seamOf(live);
        const want = { isItem: ent.s.isItem, item: ent.s.item, ctype: ent.s.ctype, useChar: ent.s.useChar };
        if (JSON.stringify(got) !== JSON.stringify(want)) bad.push({ step: n, what: 'cursor cells', got, want });
        live.s = { ...ent.s };
      }
    } else {
      if (ent.s) live.s = { ...ent.s };
      const draws = host.step();
      live.skip = 0;
      const reqs = host.takeRequests();
      if (ent.d) prevDraws = ent.d;
      let gotDraws = JSON.parse(JSON.stringify(draws));
      // a state-2 scenario compares the popup's own draws only (the event frame's DrawDefSingle etc. are not the HUD's)
      if (doc.meta.onlyRecs) gotDraws = gotDraws.filter((d) => (d.op === 'text' && doc.meta.onlyText.some(([x, y]) => d.x === x && d.y === y)) || doc.meta.onlyRecs.includes(d.rec));
      if (JSON.stringify(gotDraws) !== JSON.stringify(prevDraws ?? [])) bad.push({ step: n, what: 'draws', got: firstDiff(gotDraws, prevDraws ?? []), want: null });
      if (JSON.stringify(reqs) !== JSON.stringify(ent.r ?? [])) bad.push({ step: n, what: 'requests', got: reqs, want: ent.r ?? [] });
      if (ent.u) {
        const gotU = compState(JSON.parse(JSON.stringify(host.hud.ui.state())));
        if (JSON.stringify(gotU) !== JSON.stringify(compState(ent.u))) bad.push({ step: n, what: 'ui', got: firstDiff(gotU, compState(ent.u)), want: null });
      }
      if (ent.k) {
        const k = cells(host.hud);
        if (JSON.stringify(k) !== JSON.stringify(ent.k)) bad.push({ step: n, what: 'cells', got: k, want: ent.k });
      }
    }
    if (bad.length >= 3) return bad;
  }
  void live0;
  return bad;
}
