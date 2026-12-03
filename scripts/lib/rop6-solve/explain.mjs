/**
 * rop6-solve / explain — WHY a map is stuck, from the raw script bytes.
 *
 * When the search exhausts (or runs out of budget) with no map change, the
 * most useful statement is what the map WANTS that the start state does not
 * have: an item no block of the map ever grants, an event bit only another map
 * sets, the ChangeMap exits that exist and what guards them. This is a static,
 * over-approximating reading (`ScriptIndex`: op3/4/5 closure of every
 * tappable object's dispatch, plus every block of the map's script band); it
 * explains, it never decides — the VM decides in `sim.mjs`.
 */
import { ROP6_GS_EVENT_BITS } from '../../../src/packs/rop6/core/save.js';

export function explainStuck(env, sim, index, recipes) {
  const l = sim.loop;
  const fs = l.fieldState();
  const off = l.defOffsetState().defOffset;
  const info = env.fieldInfo(fs.fieldNo);
  const held = new Set(sim.slots());
  const band = Math.floor(off / 1000) * 1000;

  // what the map's band can produce
  const producedBits = new Set();
  const producedItems = new Set();
  const bandBlocks = [];
  for (let id = band; id < band + 1000; id += 1) {
    const i = index.info(id);
    if (!i) continue;
    bandBlocks.push(id);
    for (const b of i.setBits) if (b.val !== 0) producedBits.add(b.id);
    for (const it of i.inserts) producedItems.add(it);
  }
  // items reachable by merging what is held or producible
  const can = new Set([...held, ...producedItems]);
  for (let round = 0; round < 6; round += 1) {
    let grew = false;
    for (const r of recipes.rows) {
      if (can.has(r.x) && can.has(r.y)) for (const res of r.results) if (!can.has(res)) { can.add(res); grew = true; }
    }
    if (!grew) break;
  }

  const objects = [];
  const exits = [];
  const exitsViaVerdicts = [];
  const needItems = new Set();
  const readBits = new Set();
  for (const o of fs.objects) {
    const tappable = !!info?.tap.get(o.uid)?.points.length;
    const fired = o.scriptNo + off;
    const cl = index.closure(fired, 8);
    const ex = [];
    const items = new Set();
    const reads = new Set();
    const sets = new Set();
    const ins = new Set();
    for (const b of cl) {
      const i = index.info(b);
      for (const m of i.maps) ex.push({ block: b, op: m.op, map: m.map });
      for (const it of i.cursorItems) items.add(it);
      for (const r of i.readBits) reads.add(r);
      for (const s of i.setBits) if (s.val !== 0) sets.add(s.id);
      for (const n of i.inserts) ins.add(n);
    }
    objects.push({ uid: o.uid, tappable, fired, blocks: cl.size, exits: ex, items: [...items], reads: [...reads].slice(0, 12), sets: [...sets].slice(0, 12), inserts: [...ins] });
    for (const e of ex) exits.push({ uid: o.uid, ...e });
    // SV2: exits behind a quick-time / minigame verdict (the win or lose script) — the op3/4/5 closure never shows them
    for (const v of index.exitsViaVerdicts(fired, 8)) if (v.map !== fs.fieldNo) exitsViaVerdicts.push({ uid: o.uid, ...v });
    for (const it of items) if (it !== 0 && !can.has(it)) needItems.add(it); // item 0 is the op211 "no item" placeholder
    for (const r of reads) readBits.add(r);
  }
  // exits fired by something other than a field tap: the USE press of an item (SET_11 u32@+8) and a
  // merge recipe's script (SET_12 u32@+0xc), both band-relative (RunEventScript adds [Event+4])
  const viaItems = [];
  const s11 = env.tables.sheets.SET_11;
  for (let it = 0; s11 && it < s11.count; it += 1) {
    const sc = sim.useScriptOf(it);
    if (sc === -1) continue;
    const ex = index.exits(sc + off, 6).filter((m) => m.map !== fs.fieldNo);
    if (!ex.length) continue;
    viaItems.push({ item: it, block: sc + off, exits: ex.map((m) => `${m.block}:${m.op}>${m.map}`), held: held.has(it), producible: can.has(it) });
    if (!can.has(it)) needItems.add(it);
  }
  // exits fired by the PASS of an item (SET_11 u32@+0xc, band-relative). The inventory shows a PASS button for every
  // stored slot (count = CheckCntExistPassChar(); 0 = no PASS at all); an op208 in the script then tests the pass char
  // the chosen slot holds (CheckPassChar @0x198b50) — `needChars` (static), `charStored` (one of them is in a shown slot)
  const pass = l.itemState().pass ?? { count: 0, chars: [-1, -1] };
  const shownChars = pass.chars.slice(0, Math.min(2, pass.count));
  const viaPass = [];
  for (let it = 0; s11 && it < s11.count; it += 1) {
    const sc = sim.passScriptOf(it);
    if (sc === -1) continue;
    const ex = index.exits(sc + off, 6).filter((m) => m.map !== fs.fieldNo);
    if (!ex.length) continue;
    const passChar = new DataView(s11.rows.buffer, s11.rows.byteOffset + it * s11.stride, s11.stride).getInt16(0x16, true); // the pass TEXT char (CheckNShowPassTxt)
    const needChars = [...new Set(index.passChecks(sc + off, 6).filter((p) => p.item === it).map((p) => p.char))];
    const charStored = needChars.length ? needChars.some((c) => shownChars.includes(c)) : shownChars.length > 0;
    viaPass.push({ item: it, block: sc + off, exits: ex.map((m) => `${m.block}:${m.op}>${m.map}`), held: held.has(it), producible: can.has(it), passChar, needChars, shown: shownChars.length > 0, charStored, passable: shownChars.length > 0 && charStored });
  }
  // exits fired by the HUD closes (SV3): the Talk code [GS+0x330] (op196, IngameClose mode 2) and the Back word
  // [Event+0x10] (op127, mode 1) both run band-relative through RunEventScript — SV2 named map 198 a PASS wall while
  // its exit was the Talk close (198013 -> ... -> 203)
  const hud = l.hudInputs();
  const viaHud = [];
  for (const [kind, sc] of [['talk', hud.talkScript | 0], ['back', hud.backFlag | 0]]) {
    if (sc === -1) continue;
    const ex = index.exits(sc + off, 6).filter((m) => m.map !== fs.fieldNo);
    viaHud.push({ kind, script: sc, block: sc + off, exits: ex.map((m) => `${m.block}:${m.op}>${m.map}`) });
  }
  const viaMerges = [];
  for (const r of recipes.rows) {
    if (r.script === -1) continue;
    const ex = index.exits(r.script + off, 6).filter((m) => m.map !== fs.fieldNo);
    if (!ex.length) continue;
    viaMerges.push({ row: r.row, x: r.x, y: r.y, block: r.script + off, exits: ex.map((m) => `${m.block}:${m.op}>${m.map}`), producible: can.has(r.x) && can.has(r.y) });
  }
  const unproducedBits = [...readBits].filter((b) => b > 0 && b < ROP6_GS_EVENT_BITS && !producedBits.has(b) && sim.gs.getSwitchEvent(b) === 0).sort((a, b) => a - b); // bit 0 has no writer corpus-wide (LX1 §1): a constant
  return {
    band,
    bandBlocks: bandBlocks.length,
    exits: exits.filter((e) => e.map !== fs.fieldNo),
    exitsViaVerdicts,
    viaItems,
    viaPass,
    viaHud,
    pass: { count: pass.count, chars: pass.chars.slice() },
    viaMerges,
    missingItems: [...needItems].sort((a, b) => a - b),
    unproducedBits: unproducedBits.slice(0, 24),
    objects,
  };
}
