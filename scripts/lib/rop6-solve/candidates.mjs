/**
 * rop6-solve / candidates — the player actions available in a live state,
 * enumerated from what the facade PUBLISHES (field objects, item state, merge
 * recipes, choice rows, the live verdict model), never from script guesses.
 *
 *   quiescent scene:  tap uid           every device-tappable firing object (none, and no menu, while an OK-type
 *                                       inventory an op251 re-opened is up: it has no GoGame — SV3 fix MF1)
 *                     use(item, uid)    arm an item then tap (pruned to the items
 *                                       the dispatch can test — `ctx.useAll` lifts it)
 *                     use(item)         items whose USE press fires a script
 *                     pass(item, char)  every held item with a PASS script, to EVERY stored
 *                                       pass slot char < CheckCntExistPassChar() (SV3)
 *                     pass(item, char, uid)  the PASS-ARMED tap: only where the tap's
 *                                       dispatch has an op208 testing (item, that slot's char)
 *                     merge(x, y)       held pairs with a SET_12 recipe
 *                     menu(2)           the op196-armed mission close (HUD Talk)
 *                     menu(1)           the op127-armed Back close (HUD Back, master HT)
 *   rows last resort: row goalIdx     a listed mission row (TRUE arm, abandons the map)
 *                     episode epi     an episode-hub entry (FALSE arm: the hub prologue lists rows)
 *   choice decision:  choice row
 *   verdict decision: qte / minigame  win (+ lose / cancel when `ctx.losses`)
 *   talent question:  talent 0 / 1 (the TRUE/LIE press) + talent 2 (the countdown X leg, last)
 *   talent stop:      talent-skip (let the line play) + talent-swipe (the STOP act)
 */

export class RecipeBook {
  constructor(tables) {
    const s11 = tables.sheets.SET_11;
    const s12 = tables.sheets.SET_12;
    this.rows = []; // {row, x, y, results, script}
    this.byPair = new Map();
    const mergeable = (id) => {
      if (id < 0 || id >= s11.count) return false;
      return new DataView(s11.rows.buffer, s11.rows.byteOffset + id * s11.stride, s11.stride).getInt8(0x10) !== 0;
    };
    for (let r = 0; r < s12.count; r += 1) {
      const dv = new DataView(s12.rows.buffer, s12.rows.byteOffset + r * s12.stride, s12.stride);
      const x = dv.getUint16(0, true);
      const y = dv.getUint16(2, true);
      const rec = { row: r, x, y, results: [dv.getInt16(4, true), dv.getInt16(6, true), dv.getInt16(8, true)].filter((v) => v !== -1), script: dv.getInt32(0xc, true) };
      this.rows.push(rec);
      if (!mergeable(x) || !mergeable(y)) continue; // the s8 +0x10 leg of Item::AddItem (@0x14db88/@0x14dba4)
      const key = x <= y ? `${x},${y}` : `${y},${x}`;
      if (!this.byPair.has(key)) this.byPair.set(key, rec); // first match wins (the device scan order)
    }
  }
  /** The recipe merging items a and b (either order), or null. */
  find(a, b) { return this.byPair.get(a <= b ? `${a},${b}` : `${b},${a}`) ?? null; }
}

/** Does the dispatch of `fired` (plus its op3/4/5 closure) test any cursor item? */
export function dispatchItems(ctx, fired) {
  if (!ctx.index) return null;
  return ctx.index.cursorItems(fired, ctx.closureDepth ?? 4);
}

export function genCandidates(sim, ctx) {
  const l = sim.loop;
  const out = [];
  const end = sim.end?.end ?? 'quiet';
  if (end === 'choice') {
    for (let i = 0; i < (sim.end.rows ?? 0); i += 1) out.push({ k: 'choice', row: i });
    return out;
  }
  if (end === 'qte') {
    out.push({ k: 'qte', outcome: 'win' });
    if (ctx.losses) out.push({ k: 'qte', outcome: 'lose' });
    return out;
  }
  if (end === 'minigame') {
    out.push({ k: 'minigame', outcome: 'win' });
    if (ctx.losses) out.push({ k: 'minigame', outcome: 'cancel' });
    return out;
  }
  if (end === 'talent') {
    // cheapest first: the two presses (~20 ticks each), then the countdown X leg (~300 ticks; TL1's walkthrough
    // keys of the 8/26/68 belts use no X — the "no answer" leg)
    out.push({ k: 'talent', answer: 0 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 2 });
    return out;
  }
  if (end === 'talent-stop') {
    // the free leg first (a swipe whose stop rejoins the same continuation dedupes onto it — no useless swipes
    // in plans), then the STOP act
    out.push({ k: 'talent-skip' }, { k: 'talent-swipe' });
    return out;
  }
  if (end !== 'quiet') return out; // dead / map: nothing to offer

  const fs = l.fieldState();
  const info = sim.env.fieldInfo(fs.fieldNo);
  const slots = sim.slots();
  const items = [...new Set(slots)];

  // merges first: cheap, deterministic, and the only source of several items
  const seenPair = new Set();
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = i + 1; j < slots.length; j += 1) {
      const x = slots[i];
      const y = slots[j];
      const k = x <= y ? `${x},${y}` : `${y},${x}`;
      if (seenPair.has(k)) continue;
      seenPair.add(k);
      if (ctx.recipes.find(x, y)) out.push({ k: 'merge', x, y });
    }
  }

  // the PASS surface (verify:SV2 MF2): the production inventory shows `_sgPassBut<c>` for EVERY stored pass slot
  // c < CheckCntExistPassChar() @0x150810 whenever an item is selected (src/ui/rop6/inven.js visibleRoP6InvenCells /
  // hitsRoP6Inven: no per-item test) — CheckNShowPassTxt @0x159094 (`rop6InvenCheckPass`) only picks the pass TEXT.
  // A PASS writes [Item+0x28] = GetPassCharIndex(c) (PassItem @0x159844) and fires the item's SET_11 u32@+0xc script.
  const pass = l.itemState().pass;
  const passSlots = pass && pass.count > 0 ? Math.min(2, pass.count) : 0;
  const off = l.defOffsetState().defOffset;
  // SV3 fix (MF1): an OK-type inventory an op251 left open (`sim.inven === 0`) shows no GoGame — the field and the HUD
  // are out of reach until a press in it (use / pass / merge), so no plain tap and no HUD close is offered there
  const okTypeOpen = sim.inven === 0;
  if (info && !info.error) {
    // [p6-INT6] the candidate objects are the LOOP's live eventables (fa MF4: the same list fieldTap
    // fires from) — record-silent uids with runtime areas (map 6 uid14 post-6054) are offered, and
    // live-hidden record uids are not (their record points are stale: act() would fail tap:N:hit-M
    // closed, exactly the browser's stale-tap shape). Null (no view) falls back to the record list.
    const live = typeof l.liveEventables === 'function' ? l.liveEventables() : null;
    const objs = Array.isArray(live) ? live : fs.objects;
    for (const o of objs) {
      const t = info.tap.get(o.uid);
      // [p6-INT6] record-silent but live-tappable (fa MF4 runtime areas): the live view decides; still skipped with no verified point
      if ((!t || !t.points.length) && sim.tapPlan(o.uid) === null) continue; // device-untappable: never offered
      if (!okTypeOpen) out.push({ k: 'tap', uid: o.uid });
      if (!items.length) continue;
      const fired = o.scriptNo + off;
      const rel = ctx.useAll ? null : dispatchItems(ctx, fired);
      const passArmed = new Set();
      for (const it of items) {
        if (rel && !rel.has(it)) continue;
        out.push({ k: 'use', item: it, uid: o.uid });
        // SV3 fix (MF1): where the item's USE script can re-open the inventory (op251 in its closure) the USE-armed tap
        // may be refused (`use-tap:...:inven-reopened`), and a PASS to a slot whose leg of the script runs no op251 is
        // the device's way to the same armed tap — CheckCursor (op206/207/211) reads only [Item+0x29]/[0x2a], which a
        // PASS arms too (@0x1aa544-4e; map 17: USE 19 -> 17015 re-opens, PASS 19 to char 17 takes its op251-free arm)
        const us = sim.useScriptOf(it);
        if (passSlots && ctx.index && us !== -1 && ctx.index.reopens(us + off, ctx.closureDepth ?? 4)) {
          for (let c = 0; c < passSlots; c += 1) passArmed.add(`${it}/${c}`);
        }
      }
      // the PASS-ARMED tap: the PASS leaves the cursor armed with the slot's char (a script -1 closes the inventory
      // keeping the arm — app.js `rop6-inven-pass`, T tail @0x1aa276), and only an op208 (CheckCursor + CheckPassChar
      // @0x198b50) reads that char — so it is offered where the dispatch closure has an op208 testing (item, char)
      // (31 shipped op208 blocks sit in field-tap closures and in no PASS script's), and (above) where the USE-armed tap
      // of a cursor-tested item can be lost to a re-open
      if (passSlots && ctx.index) {
        const checks = ctx.index.passChecks(fired, ctx.closureDepth ?? 4);
        for (const it of items) {
          for (let c = 0; c < passSlots; c += 1) {
            if (checks.some((p) => p.item === it && p.char === pass.chars[c])) passArmed.add(`${it}/${c}`);
          }
        }
        for (const k of passArmed) {
          const [it, c] = k.split('/').map(Number);
          out.push({ k: 'pass', item: it, char: c, uid: o.uid });
        }
      }
    }
  }
  // items whose USE press itself fires a script (SET_11 u32@+8 != -1)
  for (const it of items) if (sim.useScriptOf(it) !== -1) out.push({ k: 'use', item: it });
  // the PASS of every held item that has a PASS script, to every slot the inventory shows
  for (const it of items) {
    if (sim.passScriptOf(it) === -1) continue;
    for (let c = 0; c < passSlots; c += 1) out.push({ k: 'pass', item: it, char: c });
  }
  if (ctx.menu !== false && !okTypeOpen && (sim.gs.headSeq | 0) !== -1) out.push({ k: 'menu', mode: 2 });
  // the HUD Back (master HT): shown iff [Event+0x10] != -1 (hud.js `back`), its tap is IngameClose mode 1 — the
  // op127-armed script fires (T _sgBackBut__OnAction @0x1af508 -> IngameClose @0x1aefb4, leg @0x1aeff8-@0x1af006)
  if (ctx.menu !== false && !okTypeOpen && (l.hudInputs().backFlag | 0) !== -1) out.push({ k: 'menu', mode: 1 });
  if (ctx.rows) {
    // the mission rows the device lists NOW, lowest first-script first (the ladder order)
    for (const r of sim.env.ladder()) {
      if (sim.rowsFired.has(r.goalIdx)) continue;
      if (l.getClearGoalState(r.goalIdx) !== 0) out.push({ k: 'row', row: r.goalIdx });
    }
    // the episode-hub entries (the FALSE arm — entering the hub is what LISTS an episode's first mission row:
    // epi 1's hub prologue 31 -> 31002 -> 32 -> 32002 op220 lists goal 120, which no epi-0 play ever lists).
    // Only hubs whose record ships are offered (the fire refuses the rest BY NAME); each fires once per path.
    for (const e of sim.env.episodes()) {
      if (sim.episodesFired.has(e.epi)) continue;
      if (e.hub === null || e.hub === undefined || e.hub < 0 || !sim.env.slmBytes(e.hub)) continue;
      out.push({ k: 'episode', epi: e.epi });
    }
  }
  return out;
}
