/** Test harness of the in-game Inventory frame (src/ui/rop4/frames/inventory.js): the HUD frame host of tests/helpers/rop4-hud-host.js with
 *  the Inventory as frame 3, the `host.inv` seam (Item bag + CSV tables, Cursor, GameData use cells, EvtPopup) and the `host.game`
 *  GameData readers (pass characters) answered from the oracle scenario's `meta` (tools/rop-audit/rop4-inventory-cpu.py). */
import fs from 'node:fs';
import path from 'node:path';
import { createInventory } from '../../src/packs/rop4/presentation/ui/frames/inventory.js';
import { createInvSeam } from '../../src/packs/rop4/domain/inventory-seam.js';
import { arrayBag } from '../../src/packs/rop4/domain/item-bag.js';
import { isItemCursor4 } from '../../src/packs/rop4/domain/cursor-type.js';
import { createCollectGame } from '../../src/packs/rop4/application/collection.js';
import { emptyCommonLanes4 } from '../../src/packs/rop4/domain/common-record.js';
import { makeHudHost } from './rop4-hud-host.js';
import { ROOT } from './rop4-ui-assets.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-inventory');
let tablesDoc = null;
const hex = (h) => (h === null ? null : Uint8Array.from(Buffer.from(h, 'hex')));

/** The CSV tables the oracle dumped (item rows, merge rows, disassemble rows) behind the Item object's table interface. */
export function oracleTables(patch = null) {
  tablesDoc ??= JSON.parse(fs.readFileSync(path.join(FIX, 'tables.json'), 'utf8'));
  const t = { ...tablesDoc, dis: tablesDoc.dis.map((r) => r.slice()) };
  for (const [row, vals] of Object.entries(patch?.dis ?? {})) t.dis[Number(row)] = vals.slice(); // a scenario's rewritten CSV rows
  const rows = t.items.map((r) => ({ mix: r.mix, type: r.type, name: hex(r.name), desc: hex(r.desc) }));
  return { itemRow: (id) => rows[id], mergeRow: (i) => t.merge[i], disRow: (i) => t.dis[i] };
}

export function makeInvHost(meta) {
  const host = makeHudHost({ bgm: meta.bgm, camera: meta.camera, opt10: meta.opt10 });
  const s0 = meta.seam0;
  const bag = arrayBag(s0.bag.slice());
  const cursorCells = { type: s0.cur[0], item: s0.cur[1], slot: s0.cur[2], show: s0.cur[3], footPrev: 0x64 };
  const gdCells = { useItem: s0.gd[0], useChar: s0.gd[1], hero: s0.gd[2], b54: -1 };
  const log = (...e) => host.request(...e);
  const lanes = emptyCommonLanes4();
  const game = createCollectGame({ lanes, inGame: () => true, log });
  game.gd.hero = meta.gd.hero;
  game.gd.passChar = meta.gd.pass.slice();
  host.game = game;
  let checkEvent = 0;
  host.inv = createInvSeam({
    tables: oracleTables(meta.arm?.patch), bag, cursorCells, gdCells, camera: () => meta.camera, log, playSound: (...a) => host.playSound(...a),
    hooks: { view: () => meta.view, checkEventValue: () => checkEvent, playGameBgMusic: () => meta.bgm, stopSound: () => host.stopSound() },
  });
  host.inv.cells = { bag, cursorCells, gdCells };
  // the GameFrame under the Inventory reads the very same Cursor / GameData cells (SetDeliveryUI @0x94884 on the ReturnFrame)
  host.gf.cursor = { isItemCursor: () => isItemCursor4(cursorCells), itemIdx: () => cursorCells.item, setShow() {}, checkObject() {}, changeCursor() {}, changeHandCursor() {} };
  host.gf.haveItem = (i) => host.inv.item.haveItem(i) === 1;
  host.gf.isHero = () => host.inv.gd.isHero() === 1;
  host.setCheckEvent = (v) => { checkEvent = v; };
  host.factories[3] = createInventory;
  host.takeRequests();
  return host;
}

/** The seam state the oracle records per frame (`s`), from the JS objects. */
export function seamState(host) {
  const S = host.inv;
  const it = S.item;
  const { bag, cursorCells: c, gdCells: g } = S.cells;
  return {
    bag: Array.from({ length: 16 }, (_, i) => bag.get(i)),
    temp: Array.from(it.temp),
    it2a: it.b2a, it2c: it.b2c,
    cur: [c.type, c.item, c.slot, c.show],
    gd: [g.useItem, g.useChar, g.hero],
    cg: S.cg.e,
    evt: [S.evt.c12, S.evt.y, S.evt.kind, S.evt.k2, S.evt.item, S.evt.str],
  };
}

const s16 = (v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const strRaw = (s) => (s === null ? null : [s.enc, s.n, s.hex]);

/** The Inventory cells as the oracle's `k`. */
export function cellsOf(f) {
  const m = (menu) => (menu ? Array.from(menu.c) : null);
  return {
    st: f.state, anim: f.anim, sel: f.sel, msel: f.msel, c7e: s16(f.c7e), c80: s16(f.c80), c82: s16(f.c82), c84: s16(f.c84),
    nch: f.nch, mod: f.mod, press: s16(f.pressed), img: f.img ? 1 : 0, m0: m(f.menu0), m1: m(f.menu1), m2: m(f.menu2), s0: strRaw(f.str94), s1: strRaw(f.str98),
  };
}

/** Replays an oracle scenario against the host; returns the first mismatches (step, what, got, want). */
export function replayInventory(doc, host) {
  const bad = [];
  let prevD = null; let prevU = null; let prevK = null; let prevS = null;
  const firstDiff = (a, b) => {
    const n = Math.max(a?.length ?? 0, b?.length ?? 0);
    for (let i = 0; i < n; i += 1) if (JSON.stringify(a?.[i]) !== JSON.stringify(b?.[i])) return { at: i, got: a?.[i], want: b?.[i], gotLen: a?.length, wantLen: b?.length };
    return null;
  };
  const chk = (n, what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push({ step: n, what, got, want }); };
  const seamCmp = (n, want) => {
    const got = seamState(host);
    const w = { ...want, temp: want.temp.slice(0, 16), it2a: want.it2a, it2c: want.it2c };
    delete w.it28;
    const g2 = { ...got }; g2.evt = got.evt.slice(0, 5); const w2 = { ...w, evt: w.evt.slice(0, 5) };
    chk(n, 'seam', g2, w2);
  };
  host.changeFrame(2, 3);
  host.takeRequests();
  for (const [n, ent] of doc.trace.entries()) {
    if (ent.in) {
      const [kind, a, b] = ent.in;
      host.pointer(kind, a, b);
    } else if (ent.key) host.key(...ent.key);
    else if (ent.ev !== undefined) { host.setCheckEvent(ent.ev); continue; } else if (ent.call) { host.frame[ent.call](); } else {
      const draws = JSON.parse(JSON.stringify(host.step()));
      if (ent.d) prevD = ent.d;
      chk(n, 'draws', firstDiff(draws, prevD), null);
    }
    const reqs = host.takeRequests();
    chk(n, 'requests', reqs, ent.r ?? []);
    if (ent.u) prevU = ent.u;
    if (ent.k) prevK = ent.k;
    if (ent.s) prevS = ent.s;
    if (host.frame && host.frame.constructor.name === 'Inventory') {
      if (prevU) {
        const u = JSON.parse(JSON.stringify(host.frame.ui.state()));
        chk(n, 'ui', firstDiff(u.comps, prevU.comps) ?? (u.scene === prevU.scene ? null : { scene: u.scene }), null);
      }
      if (prevK) chk(n, 'cells', cellsOf(host.frame), prevK);
    }
    if (prevS) seamCmp(n, prevS);
    if (bad.length >= 3) return bad;
  }
  const after = doc.meta.after;
  if (after) { // ReturnFrame landed on the GameFrame: the item cursor buttons CloseInven left on its components, the cells it wrote
    host.step(); host.step();
    chk(-1, 'class after the close', host.frame.constructor.name, 'GameHud');
    const u = JSON.parse(JSON.stringify(host.frame.ui.state()));
    chk(-1, 'hud comps 6 / 14', { 6: u.comps[6], 14: u.comps[14] }, after.hud);
    seamCmp(-1, after.seam);
  }
  return bad;
}
