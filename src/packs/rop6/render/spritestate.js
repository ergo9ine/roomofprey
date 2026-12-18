/** Pack-6 (회색도시 2) SpriteGroup steady-art tables (P6-VPF): which
 *  (sprite-set, data) the device draws per UI form at steady state, and the
 *  7-slot record read the port's 16-byte tail truncates.
 *
 *  Provenance (THEATER guest libmyst2.theater.5579f076.arm32):
 *  - Each SpriteGroup record carries 7 state u32s at rec+20
 *    (img<<16|set — `ChangeState @0x246c68` loads s16 set @[el+0x50] and s16
 *    img @[el+0x52] for the selected state @0x246c86-8c). `Construct
 *    @0x247021` memcpys 0x30 bytes to [el+0x3c] (@0x24702c-34) and ends with
 *    ChangeState(0) (@0x247088-8a), falling back to ChangeState(1) when the
 *    slot-0 data resolves nothing (@0x24708e-9e — every Sel starts at
 *    state 1: slot 0 is none).
 *  - State->slot: 0->0, 1->1, 2->2, 3/5->3, 4->4 (ChangeState tbb; the port's
 *    `roP6SpriteGroupSlotForState` in frame.js). Slots past the tail's 4th
 *    pair live in the record bytes the 16-byte tail truncates (e.g. menu
 *    NoAct slot 4 = (73,3)); this module reads all 7 from the form bytes.
 *  - Steady = SLOT 1 (VPF3 re-derivation; the VPF1 hold-last-cut model was
 *    refuted): `ProcessTick @0x246e14` auto-advances every visible state-0
 *    sprite to state 1 at cut-list end (NextCut one-shot @0x24dc44; state-0
 *    leg @0x246e7a, state-5 @0x246ea0; state 2 -> ChangeState(-1) + hide
 *    @0x246e88-9c). Ticks run on live forms (menu/title ProcessTicks call
 *    cflUiForm::ProcessTick @0x243668; the ModeBtn end callback has no
 *    direct callers). Single-cut slot-1 datas are static; multi-cut datas
 *    loop (end resets cut=0; Draw has no hold).
 *  - Cut timing (`roP6CutAtTick`): cut k shows for duration[k]+1 ticks
 *    (hold iff ++tick <= duration @0x24dc9c-b0; duration 0 = 1 tick/cut);
 *    the port steps surface-local ticks (fresh data draws cut 0, exactly
 *    like a fresh ChangeState on device).
 *  - Part-link fx: DrawFrameImplFx reads part+8 (@0x24d114) and runs
 *    fillFx (@0x24d122) for ANY nonzero part link — alpha/scale loops are
 *    device-visible. Proven legs only (scale bit1, alpha bit4-clear);
 *    the bit4 selector case (Sel/close/voice glow) is UNRESOLVED (case-0
 *    @0x24cc9e calls an unidentified [gfx+0x5c] setter) and renders
 *    identity fx (fail-closed, recorded OPEN).
 *  - Cut links are 0 for every steady data below (measured); part flips are
 *    0 except where the frame ships them (applied about the part centre by
 *    the shared painter). Parts blit unscaled at origin+dx/dy, unclipped
 *    (the title-logo precedent paints unclipped; bleeds <= 4px show).
 *
 *  @module render/rop6/spritestate
 */

export const ROP6_SPRITE_STATE_COUNT = 7;
export const ROP6_SPRITE_STATE_BASE = 20;

/**
 * Read a SpriteGroup record's 7 state slots from the form bytes.
 * @param {Uint8Array} formBytes the 1_<n>.bin bytes.
 * @param {number} offset the control's blob offset.
 * @returns {Array<{set:number,data:number}>} 7 raw slots (0xffffffff reads
 *   as {set:0xffff,data:0xffff} — never selected by the drivers below).
 */
export function roP6SpriteSlots7(formBytes, offset) {
  if (!(formBytes instanceof Uint8Array)) throw new Error('rop6-spritestate-bytes: formBytes must be a Uint8Array');
  if (!Number.isInteger(offset) || offset < 0 || offset + ROP6_SPRITE_STATE_BASE + ROP6_SPRITE_STATE_COUNT * 4 > formBytes.length) {
    throw new Error(`rop6-spritestate-oob: offset ${String(offset)} past the form bytes`);
  }
  const slots = [];
  for (let i = 0; i < ROP6_SPRITE_STATE_COUNT; i += 1) {
    const v = formBytes[offset + ROP6_SPRITE_STATE_BASE + i * 4]
      | (formBytes[offset + ROP6_SPRITE_STATE_BASE + i * 4 + 1] << 8)
      | (formBytes[offset + ROP6_SPRITE_STATE_BASE + i * 4 + 2] << 16)
      | (formBytes[offset + ROP6_SPRITE_STATE_BASE + i * 4 + 3] << 24);
    slots.push({ set: v & 0xffff, data: (v >>> 16) & 0xffff });
  }
  return slots;
}

/**
 * The steady (set, data) for one sprite at a driver-given state.
 * @param {Uint8Array} formBytes the 1_<n>.bin bytes.
 * @param {number} offset the control's blob offset.
 * @param {number} state the ChangeState value the driver holds.
 */
export function roP6SpriteSteadyAt(formBytes, offset, state) {
  const slots = roP6SpriteSlots7(formBytes, offset);
  const n = Number.isInteger(state) ? state : -1;
  const idx = n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : (n === 3 || n === 5) ? 3 : n === 4 ? 4 : -1;
  if (idx < 0 || idx >= slots.length) return { set: null, data: null, refusal: `rop6-spritestate-no-slot (state ${String(state)})` };
  const slot = slots[idx];
  if (slot.set === 0xffff && slot.data === 0xffff) return { set: null, data: null, refusal: `rop6-spritestate-none-slot (state ${String(state)})` };
  return { ...slot };
}

/** InGameMenu (form 17) row sprite/data sets, mode 0..4. */
export const ROP6_MENU_ROW_SPRITE_SETS = Object.freeze([73, 74, 75, 76, 77]);
/** InGameMenu chrome: bg / cancel / selection-effect sprite sets. */
export const ROP6_MENU_CHROME_SETS = Object.freeze({ bg: 70, cancel: 71, sel: 72 });

/**
 * One menu row's steady sprite + state (VPF3: every visible sprite rests at
 * state 1 — ProcessTick @0x246e7a auto-advances the Init/construction
 * state-0 appear without any tap, so the VPF1 tap-history distinction
 * evaporated; the Sel shows on the active row from appear-end @0x1ca090).
 * @param {number} mode row 0..4. @param {number} activeMode the live mode.
 */
export function roP6MenuRowSteady(mode, activeMode) {
  if (!Number.isInteger(mode) || mode < 0 || mode > 4) throw new Error(`rop6-spritestate-menu-mode: ${String(mode)}`);
  const set = ROP6_MENU_ROW_SPRITE_SETS[mode];
  if (mode === activeMode) return { sprite: 'Act', set, state: 1, data: 4 };
  return { sprite: 'NoAct', set, state: 1, data: 0 };
}

/** Menu chrome steady states (bg/cancel static slot 1; sel loops, always shown). */
export function roP6MenuChromeSteady() {
  return {
    bg: { set: ROP6_MENU_CHROME_SETS.bg, state: 1, data: 0 },
    cancel: { set: ROP6_MENU_CHROME_SETS.cancel, state: 1, data: 0 },
    sel: { set: ROP6_MENU_CHROME_SETS.sel, state: 1, data: 0 },
  };
}

/** Choice rows (forms 4/5 _sgAns): steady slot 1 (the 180-cut slide loop). */
export function roP6ChoiceRowSteady() {
  return { set: 9, state: 1, data: 0 };
}

/** Backlog close art (form 29 m_sgCloseBtn @464): steady slot 1 (18-cut loop). */
export function roP6BacklogCloseSteady() {
  return { set: 326, state: 1, data: 10 };
}

/** Backlog left frame (form 29 m_sgLeftFrame @112): steady slot 1 (40-cut loop). */
export function roP6BacklogFrameSteady() {
  return { set: 326, state: 1, data: 0 };
}

/** Backlog voice clone (form 29 m_sgVoiceBtn_Sample @580): steady slot 1 (16-cut loop). */
export function roP6BacklogVoiceSteady() {
  return { set: 326, state: 1, data: 6 };
}

/** Title touch-prompt + credit (form 33): steady slot 1 (touch = the 30-cut blink). */
export function roP6TitlePromptSteady() {
  return {
    notice: { set: 394, state: 1, data: 9 },
    credit: { set: 394, state: 1, data: 12 },
  };
}

/** Popup OK art (form 3 _sgButOk @372): steady slot 1. (The VPF1 12:17 pin
 *  read mid-record bytes of _sgCancel @288+8 — wrong control and slot.) */
export function roP6PopupOkSteady() {
  return { set: 12, state: 1, data: 3 };
}

/**
 * The cut index a sprite data shows after `tick` NextCut applications from
 * fresh (THEATER NextCut @0x24dc44 closed form: cut k shows for
 * duration[k]+1 ticks — hold iff ++tick <= duration @0x24dc9c-b0, so
 * duration 0 = 1 tick/cut; the list wraps to cut 0 with period
 * sum(duration+1)). Tick 0 = fresh = cut 0 (a fresh ChangeState draws cut
 * 0 before the next pump). Single-cut datas always return 0.
 * @param {Array<{duration:number}>} cuts the parsed data cuts.
 * @param {number} tick surface-local guest ticks since the data went live.
 */
export function roP6CutAtTick(cuts, tick) {
  if (!Array.isArray(cuts) || cuts.length === 0) throw new Error('rop6-spritestate-no-cuts: cut list is empty');
  if (!Number.isInteger(tick) || tick < 0) throw new Error(`rop6-spritestate-tick: ${String(tick)}`);
  let period = 0;
  for (const c of cuts) period += (Number.isInteger(c.duration) ? c.duration : 0) + 1;
  let m = period > 0 ? tick % period : 0;
  for (let i = 0; i < cuts.length; i += 1) {
    m -= ((Number.isInteger(cuts[i].duration) ? cuts[i].duration : 0) + 1);
    if (m < 0) return i;
  }
  return cuts.length - 1;
}

/**
 * Total guest ticks one data's cut list occupies (NextCut @0x24dc44: cut k
 * shows for duration[k]+1 ticks; the list wraps after the sum).
 * @param {Array<{duration:number}> | null | undefined} cuts parsed cuts.
 * @returns {number} period in ticks (0 when the list is unusable).
 */
export function rop6CutPeriodTicks(cuts) {
  if (!Array.isArray(cuts) || cuts.length === 0) return 0;
  let period = 0;
  for (const c of cuts) period += (Number.isInteger(c?.duration) ? c.duration : 0) + 1;
  return period;
}

/**
 * One slot's cut list through a parsed-set lookup (null when the slot is a
 * none slot or its data does not resolve).
 * @param {{set:number, data:number} | null | undefined} slot one record pair.
 * @param {(setNo: number) => any} parsedFor parsed sprite-set loader.
 * @returns {Array<{duration:number}> | null}
 */
export function rop6SlotCuts(slot, parsedFor) {
  if (!slot || !Number.isInteger(slot.set) || slot.set < 0 || slot.set === 0xffff
    || !Number.isInteger(slot.data) || slot.data < 0 || slot.data === 0xffff) return null;
  if (typeof parsedFor !== 'function') return null;
  let parsed = null;
  try { parsed = parsedFor(slot.set); } catch { return null; }
  const data = parsed && Array.isArray(parsed.spriteDatas) ? parsed.spriteDatas[slot.data] : null;
  return data && Array.isArray(data.cuts) && data.cuts.length > 0 ? data.cuts : null;
}

/**
 * Genuine `cflUiSpriteGroup::ProcessTick @0x246e14` settle for a steady
 * blit: a group constructed in state 0 (slot 0, appear) auto-advances to
 * state 1 (slot 1, steady/rest) when slot 0's cuts finish after
 * `sum(duration+1)` ticks (@0x246e7a NextCut one-shot @0x24dc44), and slot 1
 * then steps at the REMAINING tick count. A group whose slot 0 resolves
 * nothing starts at state 1 (Construct fallback @0x247088-9e). Callers that
 * blit a fixed (set, data) at the full guest tick must pass the settled
 * tick, not the raw one — e.g. HUD _sgMenuBut (slot0 data 1, 9 ticks) at
 * tick 45 shows rest data 0 at tick 36 (cut 18), never tick 45 (cut 22).
 * @param {Array<{set:number,data:number}>} slots the record's slot pairs.
 * @param {number} state the driver-held state (0 or 1 for steady lanes).
 * @param {number} tick guest ticks since the form went live.
 * @param {(setNo: number) => any} parsedFor parsed sprite-set loader.
 * @returns {{slot: {set:number,data:number} | null, state: number, tick: number, cutIdx: number}}
 *   settled slot + state + surface-local tick + cut index (slot null when
 *   the requested slot resolves no cuts).
 */
const ROP6_STATE_TO_SLOT = Object.freeze({ 0: 0, 1: 1, 2: 2, 3: 3, 5: 3, 4: 4 });

export function rop6SettledSteady(slots, state, tick, parsedFor) {
  const total = Number.isInteger(tick) && tick >= 0 ? tick : 0;
  const want = Number.isInteger(state) ? state : 1;
  const slotFor = (n) => {
    const idx = ROP6_STATE_TO_SLOT[n];
    return idx !== undefined && Array.isArray(slots) ? slots[idx] ?? null : null;
  };
  const done = (slot, st, tk) => {
    const cuts = rop6SlotCuts(slot, parsedFor);
    let cutIdx = 0;
    if (cuts) { try { cutIdx = roP6CutAtTick(cuts, tk); } catch { cutIdx = 0; } }
    return { slot, state: st, tick: tk, cutIdx };
  };
  const slot0 = slotFor(0);
  const slot1 = slotFor(1);
  const cuts0 = rop6SlotCuts(slot0, parsedFor);
  // Single-pair records (kind-3 lanes indexed as one slot) loop their only
  // data at the full tick — there is no appear/rest pair to settle between.
  const singlePair = !Array.isArray(slots) || slots.length <= 1 || !slot1
    || (slot1.set === 0xffff && slot1.data === 0xffff);
  if (singlePair) {
    const slot = slotFor(want) ?? slot0;
    return done(slot, want, total);
  }
  if (!cuts0) {
    // Construct fallback: no appear data -> steady state 1 at the full tick.
    return done(want === 0 ? slot1 : (slotFor(want) ?? slot1), want === 0 ? 1 : want, total);
  }
  // Groups construct in state 0 (@0x24708a) and auto-advance to state 1
  // when slot 0's cuts finish (@0x246e7a): the steady loop therefore runs
  // at tick - period(slot0), whichever steady state the driver holds.
  const slot0Ticks = rop6CutPeriodTicks(cuts0);
  if (total < slot0Ticks) return done(slot0, 0, total);
  const slot = slotFor(want) ?? slot1;
  return done(slot, want === 0 ? 1 : want, total - slot0Ticks);
}

/**
 * A sprite data's frame parts AT a guest tick (the stepper through
 * `roP6CutAtTick`; parts carry their link index so callers can apply the
 * proven fillFx legs — DrawFrameImplFx honors part links @0x24d114-22).
 * @param {{spriteDatas:Array,frames:Array}} parsed a parseRoP6SpriteSet result.
 * @param {number} data the data index.
 * @param {number} tick surface-local guest ticks since the data went live.
 * @returns {{frame:number,cut:number,parts:Array<{image:number,dx:number,dy:number,link:number}>}}.
 */
export function roP6CutParts(parsed, data, tick) {
  const sd = parsed && parsed.spriteDatas ? parsed.spriteDatas[data] : null;
  if (!sd || !Array.isArray(sd.cuts) || sd.cuts.length === 0) {
    throw new Error(`rop6-spritestate-no-data: data ${String(data)} has no cuts`);
  }
  const idx = roP6CutAtTick(sd.cuts, tick);
  const cut = sd.cuts[idx];
  const fr = parsed.frames ? parsed.frames[cut.frame] : null;
  if (!fr || !Array.isArray(fr.parts)) throw new Error(`rop6-spritestate-no-frame: data ${String(data)} cut ${String(idx)} -> frame ${String(cut.frame)} missing`);
  return { frame: cut.frame, cut: idx, parts: fr.parts.map((p) => ({ image: p.image, dx: p.dx, dy: p.dy, link: p.link })) };
}
