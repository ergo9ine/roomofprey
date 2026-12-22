// RoP5 play loop helpers extracted from host/boot.js (P5-G22 complexity refactor):
// each function receives the shared mutable rt context of one loop instance;
// cross-helper calls go through rt.<name> bindings installed by the binder below.
import { ROP5_VM_GLOBAL_SLOTS, freshRoP5EandDLanes } from '../core/vm.js';
import { createRoP5FieldView, parseRoP5SlmRecord, rop5ApplyAutoObjSetting } from '../render/field.js';
import { isLegacyRoP5EandD, readRoP5Dg } from '../core/save.js';
import { rop5BeginSubfield, rop5AlignSubfield } from './boot-play-subfield.js';

// Dg already contains op113/114/115 effects. Replaying the award can even
// take another branch (progressive items). For legacy positions, infer a
// commit only if the first save in the block follows an inventory operation.
function isItemCheckpoint(rt, pos) {
  if (pos?.kind !== 'pos') return false;
  if (typeof pos.afterItem === 'boolean') return pos.afterItem;
  for (const chunk of rt.boot.script.decoded?.chunks ?? []) {
    const block = chunk.blocks.find((b) => b.id === pos.block);
    if (!block) continue;
    const save = block.commands.findIndex((c) => c.op === 119);
    return save > 0 && block.commands.slice(0, save).some((c) => c.op >= 113 && c.op <= 115);
  }
  return false;
}

function savedSubfield(rt, lanes) {
  if (!rt.loadField || lanes.next < 0 || lanes.cur < 0 || lanes.next === lanes.cur) return null;
  if (rt.mapEdge && lanes.cur >= rt.mapEdge.size) return null;
  if (![0, 1, 2].includes(lanes.p1e)) return null;
  return { map: lanes.cur, sub: lanes.p1c, flag: lanes.p1e };
}

// ---- [p5-HE] paint art cache: `render/rop5/mount.js` (HB-H1) --------------
  // The set/image tri-state cache, the part prefetch and the cutData lookup
  // boot used to hand-roll now live in `mount` (created above): the boot reads
  // `mount.parsed/cutData/assets` and never a private map. `ART_NONE` stays as
  // the no-art painter fallback (an `art`-less host has no cache to consult).

  // ---- [p5-HA] GB field-view mount ----------------------------------------
  // The room the detective looks around in. Built ONLY when the host supplied a
  // `loadField(map)` adapter; the census passes none so this whole section stays
  // dormant and the scene view keeps `slm:false`/`field:null`. The bytes come from
  // the staged slm record `slm.png/1_<slot>.bin` the map number names (the slm
  // index is identity 0..197, FB §5); parse + build run async exactly like the
  // sprite art cache, and a refused/missing record is a silent no-field (never a
  // throw out of the frame loop — the reachable invariant).
export function rop5PlayMountFieldBytes(rt, mapNo, bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    // A restored child may finish while the parent is still loading. Validate
    // preloaded bytes too, before they can be mounted from the cache.
    if (rt.requestedFieldMap !== mapNo) {
      parseRoP5SlmRecord(u8);
      rt.fieldSets.set(mapNo, u8);
      return;
    }
    rt.fieldSets.set(mapNo, u8);
    rt.fieldMap = mapNo;
    rt.fieldView = rop5ApplyAutoObjSetting(
      createRoP5FieldView(u8, { viewW: rt.surface.width, viewH: rt.surface.height }),
      rt.autoObjState,
      mapNo,
      { objShow: (uid) => rt.objShowBit(mapNo, uid), tables: rt.tables },
    );
  }

export function rop5PlayFailFieldLoad(rt, mapNo, err) {
    rt.fieldSets.set(mapNo, null); // named record, no field from here on
    if (rt.requestedFieldMap === mapNo) { rt.fieldMap = null; rt.fieldView = null; }
    rt.fieldLog.push(`map${mapNo}:${String(err?.message ?? err).slice(0, 96)}`);
  }

export function rop5PlayRequestField(rt, mapNo) {
    if (!rt.loadField || typeof rt.loadField !== 'function') return;
    if (!Number.isInteger(mapNo) || mapNo < 0) return;
    rt.requestedFieldMap = mapNo;
    if (rt.fieldSets.has(mapNo)) {
      const cached = rt.fieldSets.get(mapNo);
      if (cached) {
        try { rt.mountFieldBytes(mapNo, cached); }
        catch (err) { rt.failFieldLoad(mapNo, err); }
      } else if (cached === null) { rt.fieldMap = null; rt.fieldView = null; }
      return;
    }
    rt.fieldSets.set(mapNo, undefined);
    let raw;
    try {
      raw = rt.loadField(mapNo);
    } catch (err) {
      rt.failFieldLoad(mapNo, err);
      return;
    }
    if (raw && typeof raw.then === 'function') {
      Promise.resolve(raw)
        .then((bytes) => rt.mountFieldBytes(mapNo, bytes))
        .catch((err) => rt.failFieldLoad(mapNo, err));
      return;
    }
    try {
      rt.mountFieldBytes(mapNo, raw);
    } catch (err) {
      rt.failFieldLoad(mapNo, err);
    }
  }

/** [mapRec+0x58] of a map (Construct @0x196962-64): {record, band} | {pending:true} | {unknown:true}. */
export function rop5PlayMapBandOf(rt, map) {
    const bytes = rt.fieldSets.get(map);
    if (bytes === null) return { record: false }; // ShowField NULL
    if (rt.mapEdge) return map < rt.mapEdge.size ? { record: true, band: rt.mapEdge.bandOfSlot(map) } : { record: false };
    if (bytes instanceof Uint8Array) return { record: true, band: parseRoP5SlmRecord(bytes).defOffset }; // null = 0xffffffff
    return rt.loadField ? { pending: true } : { unknown: true };
  }

/** [p5-S09] SetGameState(mode, 1) @0x150df4 -> LoadState(3|4) @0x150d20-44 -> LoadField @0x14f110.
   *  `fallback`: {kind:'pos', block, def, scvars} | {kind:'caller', block} | null (port-only checkpoint re-entry, §2.4g). */
export function rop5PlayLoadStateMap(rt, mode, ctx = {}) {
    const lanes = rt.pendingVmLanes?.kind === 'full' ? rt.pendingVmLanes.lanes.map : (rt.session ? rt.session.mapState() : freshRoP5EandDLanes().map);
    const map = lanes.next !== -1 ? lanes.next : lanes.cur; // @0x14f114-0x14f128
    const valid = Number.isInteger(map) && map >= 0 && (!rt.mapEdge || map < rt.mapEdge.size);
    if (!valid && !ctx.fallback) { // no field record: RunMapFirstExec's cbz @0x151728 fires nothing (resolved now)
      rt.loadLog.push({ via: ctx.via ?? 'host', mapLoad: mode, map, fired: false, reason: 'no-field' });
      rt.mapLoad = null;
      return null;
    }
    // [p5-S12] P5-C15: a host with no map data (neither mapEdge nor loadField) cannot run LoadField @0x14f110 —
    // [mapRec+0x58] is unknown. An UNLOCKED offset needs that band (SetDefScriptOffset([rec+0x58],0) @0x14f146/@0x151734),
    // so without a fallback the re-entry resolves now as the no-record arm (RunMapFirstExec cbz @0x151728 ->
    // SetGameState(0,1) @0x15174e-5a). A LOCKED offset skips the arm (@0x151732) and still fires below.
    const lockedNow = rt.pendingVmLanes?.kind === 'full' ? rt.pendingVmLanes.lanes.def.offset !== -1 : Boolean(rt.session?.defOffsetState().locked);
    if (valid && !ctx.fallback && !lockedNow && rt.mapBandOf(map).unknown) {
      rt.loadLog.push({ via: ctx.via ?? 'host', mapLoad: mode, map, fired: false, reason: 'rop5-play-map-band-unstaged (no mapEdge/loadField host: [mapRec+0x58] unknown, RunMapFirstExec @0x151720 cannot arm)' });
      rt.mapLoad = null;
      if (rt.liveSession()) rt.session.setInGameState(0);
      return null;
    }
    // mode 4: PausePlayTime(1) @0x150d2c — gClUserData unmodelled (S08 U2); ShowLoadingView(0) @0x150d38: host view
    const child = valid ? savedSubfield(rt, lanes) : null;
    rt.subfield = null;
    rt.parentField = null;
    rt.mapLoad = { mode, map, child, valid, via: ctx.via ?? 'host', firstPlay: Boolean(ctx.firstPlay), fallback: ctx.fallback ?? null };
    if (rt.liveSession()) rt.session.setInGameState(mode);
    // Cache both fields before opening a saved inset.
    if (child) rt.requestField(child.map);
    if (valid) rt.requestField(map);
    return rt.mapLoad;
  }

/** [p5-S09] cGameInGameState::Run in state 3/4 @0x151770-0x15178e: CheckAndPlayForFirstPlay when
   *  [state+0x34] (RealRunNewGame's CTor @0x14f618), then RunMapFirstExec @0x151720. */
export function rop5PlayArmPosBandBase(rt, band, noField) { // [P5-G10] pos-resume band base
    if (noField) return;
    const d0 = rt.session.defOffsetState();
    if (!d0.locked && Number.isInteger(band.band)) rt.session.setDefScriptOffset(band.band, false);
    rt.session.loadDefOffset(rt.session.defOffsetState().offset, false);
  }

function failSavedSubfield(rt, ml) {
  const reason = 'rop5-play-subfield-load:' + ml.child.map;
  rt.parentField = null;
  rt.subfield = null;
  rt.refuse(reason);
  return { fired: false, via: 'subfield', reason };
}

function rop5PlayMapFirstBandLeg(rt, p) {
  const { ml, band, rec } = p;
  rt.enterFire(); // menu/refused resets + the pending VM lanes, before the view request
  if (ml.valid) rt.requestField(ml.map);
  if (ml.child) {
    rop5BeginSubfield(rt, ml.child);
    if (!rt.fieldView || rt.fieldMap !== ml.child.map) return failSavedSubfield(rt, ml);
    rop5AlignSubfield(rt);
  }
  const d0 = rt.session.defOffsetState();
  const arm = !d0.locked && Number.isInteger(band.band); // SetDefScriptOffset([rec+0x58], 0) @0x151734 (-1 = null: no arm)
  const target = arm ? band.band : d0.offset;
// [p5-S12] S09 hand-off 5 closed by construction: a known band always arms >= 2000 when unlocked; only a LOCKED restored
// offset < 1000 (pre-S12 port saves from the old block-1 boot walk) still takes the fallback — the legacy-save guard.
// [P5-G10] a `pos` fallback INSIDE this map's band wins over the band head
// (EP.1 block 2002 in map 0's 2000 band): firing the head would skip the
// saved block's opening. Below-band pos keeps the native Continue (band
// head). The pos branch below still arms the band as its defOffset base.
  let nextBand = null;
  try { nextBand = ml.valid && rt.mapEdge ? rt.mapEdge.bandOfSlot((ml.child?.map ?? ml.map) + 1) : null; } catch { nextBand = null; }
  const usePosition = rt.rop5PosWinsOverBand(ml.fallback, band.band, nextBand)
    && !isItemCheckpoint(rt, ml.fallback);
  if (!usePosition && (target >= 1000 || !ml.fallback)) { // a fallback never mutates the offset or its lock
    if (arm) rt.session.setDefScriptOffset(band.band, false);
    rt.session.loadDefOffset(rt.session.defOffsetState().offset, false); // [state+0x24] = 0 @0x15173c
    // A restored child uses the same b2 flag as a live op250. Only the
    // outer map starts under the opaque first-exec cover (@0x150f22).
    // Applying it again here leaves op167 gated until the next entry.
    rt.session.runEventScript(0, false, { b1: true, b2: Boolean(ml.child), rgb: rt.dPass.initRgb });
    rt.lastBlock = target;
    rt.phase = 'scene';
    rt.world = 'ingame';
    rt.loadLog.push({ ...rec, fired: true, block: target, firedVia: 'map-first-exec' });
    return { fired: true, block: target, via: 'map-first-exec' };
  }
  return null;
}

function rop5PlayMapFirstPosLeg(rt, p) {
  const { ml, band, rec, noField } = p;
  if (ml.fallback?.kind !== 'pos') return null; // port-only (p5-Y): the checkpoint's own scene head
  rt.armPosBandBase(band, noField); // [P5-G10] band base before the saved-block fire
  // An older position-only save may have a valid offset but no map number.
  // Only use that offset if the corresponding entry script is present.
  let block = ml.fallback.block;
  if (noField && isItemCheckpoint(rt, ml.fallback)) {
    const offset = ml.fallback.def?.offset ?? rt.pendingVmLanes?.lanes?.def?.offset ?? rt.session?.defOffsetState().offset;
    if (offset >= 1000 && rt.boot.script.decoded?.chunks?.some((c) => c.blocks.some((b) => b.id === offset))) block = offset;
  }
  const f = rt.startBlock(block, { entered: !noField }); // enterFire ran above when the field was valid
  // pos-only storage: enter active event state (mode 1, leaving map-load mode 3/4), then apply saved scvars/def
  if (f.status === 'fired') {
    rt.session.setInGameState?.(1);
    if (ml.fallback.scvars) rt.session.loadScvars(ml.fallback.scvars);
    if (ml.fallback.def) rt.session.loadDefOffset(ml.fallback.def.offset, ml.fallback.def.locked);
  }
  if (ml.valid && noField) rt.requestField(ml.map);
  rt.loadLog.push({ ...rec, fired: f.status === 'fired', block, firedVia: 'pos-fallback' });
  return { fired: f.status === 'fired', block, via: 'pos-fallback' };
}

function rop5PlayMapFirstCallerLeg(rt, p) {
  const { ml, rec, noField, deferred } = p;
  if (ml.fallback?.kind !== 'caller') return null; // the crossing fires its caller-named head next (enterChapter)
  if (noField) rt.enterFire(); // apply the restored VM lanes now (once per fire, §2.4d)
  rt.session.loadDefOffset(rt.session.defOffsetState().offset, false); // RunMapFirstExec's [0x24]=0 @0x15173c precedes every crossing fire
  if (deferred) { // enterChapter already returned 'pending': fire its caller-named head here
    const f = rt.startBlock(ml.fallback.block, { entered: true });
    if (f?.status === 'fired') {
      rt.session.setInGameState?.(1);
      if (rt.mapEdge) rt.session.loadDefOffset(rt.mapEdge.bandOfBlock(ml.fallback.block), false);
    }
    rt.loadLog.push({ ...rec, fired: f.status === 'fired', block: ml.fallback.block, firedVia: 'caller' });
    return { fired: f.status === 'fired', block: ml.fallback.block, via: 'caller' };
  }
  rt.loadLog.push({ ...rec, fired: false, firedVia: 'caller' });
  return { fired: false, via: 'caller' };
}

export function rop5PlayRunMapFirstExec(rt, { deferred = false } = {}) { // deferred: the frame hook, after the sync caller returned
    const ml = rt.mapLoad;
    if (!ml) return null;
    // [p5-S09-mfix] A-03: ShowField runs synchronously inside LoadField (@0x14f110-0x14f146)
    // before RunMapFirstExec (@0x151720). Track field-construction completion separately from
    // band availability and offset locking so the first script never fires before fieldView mounts.
    const fieldPending = ml.valid && typeof rt.loadField === 'function' && rt.fieldSets.get(ml.map) === undefined;
    if (ml.child && rt.fieldSets.get(ml.child.map) === undefined) return { pending: true };
    const band = ml.valid ? rt.mapBandOf(ml.child?.map ?? ml.map) : { record: false };
    // a stashed restore locks the fresh session's offset unless it is -1 (SetDefScriptOffset @0x14f100-02)
    const lockedNow = rt.pendingVmLanes?.kind === 'full' ? rt.pendingVmLanes.lanes.def.offset !== -1 : Boolean(rt.session?.defOffsetState().locked);
    if (fieldPending || (band.pending && !lockedNow)) return { pending: true };
    rt.mapLoad = null;
    if (ml.firstPlay && typeof rt.audio.resumeSavedSound === 'function') { try { rt.audio.resumeSavedSound(); } catch { /* expected: best effort */ } }
    const rec = { via: ml.via, mapLoad: ml.mode, map: ml.map };
    const noField = !ml.valid || band.record === false;
    if (ml.child && (noField || !rt.fieldSets.get(ml.map))) return failSavedSubfield(rt, ml);
    const p = { ml, band, rec, noField, deferred };
    const bandResult = noField ? null : rop5PlayMapFirstBandLeg(rt, p);
    if (bandResult) return bandResult;
    const posResult = rop5PlayMapFirstPosLeg(rt, p);
    if (posResult) return posResult;
    const callerResult = rop5PlayMapFirstCallerLeg(rt, p);
    if (callerResult) return callerResult;
    if (rt.liveSession()) rt.session.setInGameState(0); // SetGameState(0,1) @0x15174e-5a
    rt.loadLog.push({ ...rec, fired: false, reason: 'no-field' });
    return { fired: false, via: 'no-field' };
  }

/** [p5-Y] In-chapter resume: the checkpoint's scene-head re-entry. The
   *  engine never stores a PC (`SetNewGame` @0x14f0d9); its continue path
   *  loads the Dg record (`LoadField` @0x14f111) and re-enters the CURRENT
   *  scene head. [p5-AA] W handoff — the var leg is now engine-parity, not a
   *  refusal: the device restores the 32 script vars through
   *  `cflScript::LoadScpVariable` CODE @0x10c4f8 before the scene runs (32
   *  value words into the stride-8 global bank at [sc+0x110], sign word the
   *  arithmetic extension — exactly what `SaveScpVariable` @0x10c535
   *  persisted into `ed.scvars`). The session mirrors the loader with
   *  `loadScvars`; a VAR-TAINTED checkpoint now replays on the same var
   *  state it was written with. Malformed lanes still refuse BY NAME, never
   *  a silent skip of the restore. */
export function rop5PlayPosLanesOf(_rt, pos) {
    if (!pos) return null;
    const vars = pos.scvars;
    if (!Array.isArray(vars) || vars.length !== ROP5_VM_GLOBAL_SLOTS || vars.some((v) => !Number.isInteger(v))) return null;
    if (pos.def !== undefined && pos.def !== null
      && (!Number.isInteger(pos.def.offset) || typeof pos.def.locked !== 'boolean')) return null;
    return { scvars: vars, def: pos.def ?? null };
  }

function rop5PlayResumeValidate(rt, pos) {
  if (!Number.isInteger(pos.block) || pos.block < 1000) {
    return rt.frozenPlay({ resumed: false, reason: `rop5-play-chapter-entry-unproven (pos block ${String(pos.block)})` });
  }
  const vars = pos.scvars;
  if (!Array.isArray(vars) || vars.length !== ROP5_VM_GLOBAL_SLOTS || vars.some((v) => !Number.isInteger(v))) {
    return rt.frozenPlay({ resumed: false, reason: 'rop5-play-position-malformed (scvars lane is not 32 integer value words)' });
  }
  if (pos.def !== undefined && pos.def !== null
    && (!Number.isInteger(pos.def.offset) || typeof pos.def.locked !== 'boolean')) {
    return rt.frozenPlay({ resumed: false, reason: 'rop5-play-position-malformed (def lane is not {offset:s32, locked:bool})' });
  }
  return null;
}

function rop5PlayResumePosOnlyLanes(rt, pos) {
  if (pos.sw !== undefined && pos.sw !== null) {
    const bad = rt.gameSwitch.restoreEvents(pos.sw);
    if (bad) return rt.frozenPlay({ resumed: false, reason: `rop5-play-position-malformed (${bad})` });
  }
  if (Array.isArray(pos.item)) {
    const bad = rt.item.loadItem(pos.item);
    if (bad) return rt.frozenPlay({ resumed: false, reason: `rop5-play-position-malformed (${bad})` });
    rt.item.initValue();
  }
  return null;
}

export function rop5PlayResumePosition(rt) {
    const pos = rt.positionOf();
    if (!pos) {
      return rt.frozenPlay({ resumed: false, reason: 'rop5-play-position-absent' });
    }
    const invalid = rop5PlayResumeValidate(rt, pos);
    if (invalid) return invalid;
    const pl = rt.posLanesOf(pos);
    if (Number.isInteger(pos.chapter)) rt.chapter = pos.chapter;
    // RealRunNewGame(false,-1,-1) @0x151814 (Continue: MainMenuIntro mode 2 @0x1589ba; route @0x1600fc)
    if (typeof rt.audio.stopAllForChapter === 'function') { try { rt.audio.stopAllForChapter(); } catch { /* expected: best effort */ } } // @0x151828
    const hasDg = Boolean(rt.storage) && Number.isInteger(rt.chapter) && rt.chapter >= 0 && Boolean(readRoP5Dg(rt.storage, rt.chapter).rec);
    if (hasDg) {
      rt.loadDataType(1, 0, { via: 'resumePosition', chapter: rt.chapter }); // @0x151870
    } else {
      // pos-only storage (p5-Y records with no Dg): the existing port lanes, unchanged — pos.sw restoreEvents,
      // pos.item loadItem + initValue (with their malformed refusals), then scvars/def after the fire.
      const laneRefusal = rop5PlayResumePosOnlyLanes(rt, pos);
      if (laneRefusal) return laneRefusal;
    }
    // LoadDataType(6) @0x15187a: User passthrough. SetGameState(3,1) @0x151888:
    // pos-only storage carries its scvars/def into the fallback (applied after the fire, also when deferred); a Dg already loaded both
    rt.loadStateMap(3, { via: 'resumePosition', firstPlay: true,
      fallback: { kind: 'pos', block: pos.block, afterItem: pos.afterItem, def: hasDg ? null : (pl?.def ?? null), scvars: hasDg ? null : (pl?.scvars ?? null) } });
    const r = rt.runMapFirstExec() ?? { fired: false, block: pos.block, via: 'pos-fallback' };
    if (r.pending) { // unlocked offset + the host field record still loading: the next frame fires (§3.5)
      return rt.frozenPlay({ status: 'pending', resumed: true, chapter: rt.chapter, block: null, varsRestored: true, via: 'map-load-pending' });
    }
    return rt.frozenPlay({ status: r.fired ? 'fired' : 'idle', resumed: r.fired, chapter: rt.chapter, block: r.block, varsRestored: r.fired, via: r.via });
  }

/** [p5-S11] P5-C39: the player Continue = intro CloseProc mode 2 @0x1589ba -> RealRunNewGame(false) @0x151814:
   *  ChStopBgm @0x1589c2 + ChStopAll @0x151828, Pop(1)/Push(5) + CloseUI, strh row.s16@0 -> [GS] @0x1589fc,
   *  LoadDataType(1,0) @0x151870, LoadDataType(6) @0x15187a (User passthrough), SetGameState(3,1) @0x151888 (CTor
   *  [state+0x34]=1 @0x151842 = first play). Gated like b22d: ExistNonClearDGSaveFile @0x189bb0. */
function rop5PlayContinueEntry(rt, ed, target) {
  const map = isLegacyRoP5EandD(ed) ? -1 : (ed.state_loadNextMap !== -1 ? ed.state_loadNextMap : ed.state_0x14);
  const mapOk = Number.isInteger(map) && map >= 0 && (!rt.mapEdge || map < rt.mapEdge.size);
  const pos = rt.positionOf();
  const fb = pos && pos.chapter === target && Number.isInteger(pos.block) && pos.block >= 1000
    ? { kind: 'pos', block: pos.block, afterItem: pos.afterItem, def: null, scvars: null } : null; // S09 §2.4g port fallback (a loaded Dg carries scvars/def)
  return { ok: mapOk || Boolean(fb), map, fb };
}

export function rop5PlayContinueChapter(rt, { chapter: ch, via = 'continueChapter', entered = false } = {}) {
    const target = ch === undefined ? rt.chapter : ch;
    const no = (reason) => rt.frozenPlay({ status: 'refused', resumed: false, reason });
    if (!(Number.isInteger(target) && target >= 0 && target <= 999)) return no('rop5-play-continue-no-chapter (GetSfDgFileName NULL for GS+0 < 0 @0x189b70)');
    if (!entered && rt.world === 'ingame' && rt.phase === 'scene') return rt.frozenPlay({ status: 'running', resumed: false, block: rt.lastBlock });
    if (!rt.dgFileExists(target)) return no(`rop5-play-continue-unavailable (ExistNonClearDGSaveFile(${target}) @0x189bb0 = 0)`);
    const probe = readRoP5Dg(rt.storage, target);
    if (!probe.rec) return no(`rop5-play-continue-dg-unreadable (${probe.refusal}; natively LoadSfDgFile -> InitDGameData @0x18b1ba, whose map the port cannot name)`);
    const entry = rop5PlayContinueEntry(rt, probe.rec.ed, target);
    if (!entry.ok) return no(`rop5-play-continue-no-entry (Dg(${target}) names no field (map ${entry.map}) and no port pos lane names this chapter)`);
    const fb = entry.fb;
    rt.chapter = target;
    if (!entered) rt.enterInGame(via);
    if (typeof rt.audio.stopAllForChapter === 'function') { try { rt.audio.stopAllForChapter(); } catch { /* expected: best effort */ } }
    rt.loadDataType(1, 0, { via, chapter: target });
    rt.loadStateMap(3, { via, firstPlay: true, fallback: fb });
    const r = rt.runMapFirstExec() ?? { fired: false, via: 'no-field' };
    if (r.pending) return rt.frozenPlay({ status: 'pending', resumed: true, chapter: rt.chapter, block: null, via: 'map-load-pending' });
    return rt.frozenPlay({ status: r.fired ? 'fired' : 'idle', resumed: r.fired === true, chapter: rt.chapter, block: r.block ?? null, via: r.via });
  }

/** [p5-S11 mfix A-03] the SET_32 row the title is created for. Natively MainMenuIntro::CreateForm(row) @0x15b0d2 is
   *  reached from the selected route row, and StartUp @0x159574 probes THAT row's chapter ([this+0x224] -> ldrsh [row]
   *  @0x1595a8); CloseProc mode 2 then installs the same row chapter in GS+0 (strh @0x1589fc). The boot title has no
   *  tile, so its row is the restored/current GS+0 chapter (never the constant intro chapter 0, which hid a later
   *  chapter's Dg and sent RBB1 down the fresh-start branch that rewrites it). GS+0 null (no save) or without a
   *  SUBCHAPTER row (kind 0 / -1 cannot reach CreateForm) keeps the boot row. */
export function rop5PlayIntroRowChapter(rt) {
    if (!Number.isInteger(rt.chapter)) return rt.ROP5_BOOT_INTRO_CHAPTER;
    return rt.rop5RouteNodes(rt.tables).some((r) => r.index === rt.chapter && r.kind !== 0) ? rt.chapter : rt.ROP5_BOOT_INTRO_CHAPTER;
  }

/** [p5-S11] the probe StartUp @0x159574 reads (b22d = ExistNonClearDGSaveFile(row.s16@0) @0x1595ae).
 *  Accepts a chapter number (legacy) or `{chapter, completionRate, existDg}`
 *  (the Wave 2 RouteMap handoff: the session seeds the tapped node's
 *  completion rate before `boot.enterIntro()` re-reads the probe). */
export function rop5PlayIntroStartUp(rt, arg = null) {
    const opts = arg && typeof arg === 'object' ? arg : null;
    const ch = opts
      ? (Number.isInteger(opts.chapter) ? opts.chapter : rt.introRowChapter())
      : (Number.isInteger(arg) ? arg : rt.introRowChapter());
    const rate = opts && Number.isFinite(opts.completionRate)
      ? opts.completionRate
      : (Number.isFinite(rt.introCompletionRate) ? rt.introCompletionRate : null);
    rt.introChapter = ch;
    if (rate !== null) rt.introCompletionRate = rate;
    return rt.frozenPlay({
      chapter: ch,
      existDg: opts && typeof opts.existDg === 'boolean' ? opts.existDg : rt.dgFileExists(ch),
      via: 'GameUtilSave::ExistNonClearDGSaveFile @0x189bb0 (StartUp bl @0x1595ae)',
      ...(rate !== null ? { completionRate: rate } : {}),
    });
  }

/** [p5-S11] cGameMainMenuIntro::OnSpriteEnd_CloseProc @0x158928, the world half. Returns {ok, arg, …}. */
export function rop5PlayIntroCloseProc(rt, rec = {}) {
    const ch = Number.isInteger(rec.chapter) ? rec.chapter : rt.introChapter;
    if (rec.arg === 0) {
      rt.enterMainMenu({ via: rt.ROP5_INTRO_CLOSEPROC_VIA[0], focus: ch });
      return rt.frozenPlay({ ok: true, arg: 0, world: rt.world });
    }
    if (rec.arg === 1) {
      const r = rt.newGame({ chapter: ch });
      return rt.frozenPlay({ ok: r.status === 'fired' || r.status === 'pending', arg: 1, result: r });
    }
    if (rec.arg === 2) {
      const r = rt.continueChapter({ chapter: ch, via: rt.ROP5_INTRO_CLOSEPROC_VIA[2] });
      return rt.frozenPlay({ ok: r.status !== 'refused', arg: 2, result: r });
    }
    return rt.frozenPlay({ ok: true, arg: rec.arg ?? null, note: 'CloseProc: [0x22f] outside 0..2 -> SetDead only (@0x158946)' });
  }

/** [p5-S12] P5-C15/C16: the PLAYER route crossing. Native: OnSpriteEnd_MainForm case 2 @0x1600aa (ChStopBgm @0x1600b2,
   *  Pop/Push(5) @0x1600c0/@0x1600ce, CloseUI @0x1600dc, strh node->[GS] @0x1600ee, RunNewGame(0,-1,-1) @0x1600fc)
   *  continues the node's Dg. A node with no Dg is natively reached through route -> intro (__CloseForm(0) @0x15bf9e ->
   *  MainMenuIntro::CreateForm(row) @0x160082, S22) -> New Game (CloseProc mode 1): this port collapse enters its
   *  SET_32 +0x18 start map. Never a clear-tail head. */
export function rop5PlayCrossChapter(rt, node, { via = rt.ROP5_ROUTE_ENTER_GAME_VIA } = {}) {
    if (!Number.isInteger(node) || node < 0 || node > 999) rt.playFail(`route node ${String(node)} outside the s16 save range 0..999`);
    const route = rt.rop5RouteNodes(rt.tables);
    if (!route.some((r) => r.index === node && r.kind !== 0)) {
      rt.refuse(`rop5-play-route-node-unknown (SET_32 SUBCHAPTER has no node ${node})`);
      return rt.frozenPlay({ status: 'refused', leg: 'refused', node, reason: rt.refusal });
    }
    rt.enterInGame(via);
    if (rt.dgFileExists(node)) { // RealRunNewGame(false) -> LoadDataType(1,0) loads Dg(GS+0)
      const r = rt.continueChapter({ chapter: node, via, entered: true });
      if (r.status === 'refused') rt.refuse(r.reason);
      return rt.frozenPlay({ ...r, leg: r.status === 'refused' ? 'continue-refused' : 'continue', node });
    }
    const r = rt.realRunNewGame({ chapter: node, via, entered: true });
    if (r.status === 'refused') rt.refuse(r.reason);
    return rt.frozenPlay({ ...r, leg: 'new-game', node });
  }

/** [p5-S12] PORT HARNESS: cross into `node` through a caller-named corpus head (ROP5_ROUTE_HEADS — clear proof
   *  for the route verifier and the headless ending walk). The native player crossing is `crossChapter`.
   * Enter the next chapter offline (Q-progress §1c). The native reaches a new
   * episode through the route map: `RunNewGame` @0x151899 sets a map/scene
   * from the world-map event (`SetLoadMapForWorldMap @0x150e58 -> RunEventScript
   * @0x150f0e`), so the specific block id the map-event fires is not derivable
   * offline — the NODE->scene EDGE is server-fed (that part is settled). [p5-DA
   * correction] The episode controllers are NOT halted on `op216 getSwitchEvent`
   * as an earlier record claimed: `GetSwitchEvent` is a LOCAL GameSwitch save
   * read (the scripts arm the flags via op205 and read them back), so once the
   * flag store is modelled the controllers branch on real offline state. The
   * port still enters an episode at a caller-supplied, corpus-proven first
   * scene block id because the MAP EVENT that names it is not derivable, not
   * because the branch is a server read (§2 scenes: 17002/16002/3012/3015 run
   * clean and mount real text; 3000 now reaches done on the modelled store).
   * `node` is the route-node index this scene belongs to (its op83 clears that
   * node, §1b); it becomes the save `chapter`. There is NO internal
   * `node -> block` magic map (that was a guess): the caller names the proven
   * block, we refuse by name.
   */
function rop5PlayValidateChapterEntry(rt, node, entryBlock) {
  if (!Number.isInteger(node) || node < 0 || node > 999) {
    rt.playFail(`route node ${String(node)} outside the s16 save range 0..999`);
  }
  const route = rt.rop5RouteNodes(rt.tables);
  if (!route.some((r) => r.index === node && r.kind !== 0)) {
    rt.refuse(`rop5-play-route-node-unknown (SET_32 SUBCHAPTER has no node ${node}; rows ${route.filter((r) => r.kind !== 0 && r.index >= 0).map((r) => r.index).join(',')})`);
    return rt.frozenPlay({ status: 'refused', reason: rt.refusal });
  }
  if (!Number.isInteger(entryBlock) || entryBlock < 1000) {
    rt.refuse('rop5-play-chapter-entry-unproven (the offline port enters a caller-named, corpus-proven scene block; the node->scene EDGE is the world-map event that is not derivable offline, Q-progress §1c — the route flags themselves are local GameSwitch state, [p5-FA] drained by the route tap via ROP5_ROUTE_HEADS)');
    return rt.frozenPlay({ status: 'refused', reason: rt.refusal });
  }
  if (rt.mapEdge && rt.mapEdge.bandOfBlock(entryBlock) === null) {
    rt.refuse(`rop5-play-chapter-entry-band-unstaged (no staged slm field record carries the band of block ${entryBlock}; LoadField @0x14f145 has nothing to arm — never a guessed defOffset)`);
    return rt.frozenPlay({ status: 'refused', reason: rt.refusal });
  }
  return null;
}

export function rop5PlayEnterChapter(rt, node, entryBlock) {
    if (entryBlock === undefined) return rt.crossChapter(node); // [p5-S12] no caller-named head: the native crossing
    const refused = rop5PlayValidateChapterEntry(rt, node, entryBlock);
    if (refused) return refused;
    if (rt.world === 'mainmenu') rt.enterInGame(rt.ROP5_ROUTE_ENTER_GAME_VIA);
    // [p5-S09] U4: RunNewGame(false,-1,-1) @0x1600fc after strh [GS] @0x1600ee -> RealRunNewGame -> LoadDataType(1,0):
    // the whole D payload (LoadEandDGameData) or InitEandDGameData, the Item lane through loadChapterItemLane, then K.
    if (typeof rt.audio.stopAllForChapter === 'function') { try { rt.audio.stopAllForChapter(); } catch { /* expected: best effort */ } } // ChStopAll @0x151828
    const ld = rt.loadDataType(1, 0, { via: 'enterChapter', chapter: node });
    if (ld.dgRefusal) rt.eventLog.push(`enter-item:dg.${node}:unreadable:${ld.dgRefusal}`);
    else if (ld.itemNote) rt.eventLog.push(`enter-item:dg.${node}:${ld.itemNote}`);
    if (ld.k) rt.eventLog.push(`enter-k:${ld.k}`);
    rt.chapter = node;
    let r = null;
    if (ld.dg === 'loaded') { // SetGameState(3,1) @0x151888 -> the checkpoint's own map band (S07 risk 9)
      rt.loadStateMap(3, { via: 'enterChapter', firstPlay: true, fallback: { kind: 'caller', block: entryBlock } });
      r = rt.runMapFirstExec();
      if (r?.fired) return rt.frozenPlay({ status: 'fired', block: r.block, firedVia: 0x150f14, resumed: true });
      if (r?.pending) return rt.frozenPlay({ status: 'pending', block: null, resumed: true });
    }
    rt.mapLoad = null;
    // the caller-named head (S12 replaces it with the entry map's RunMapFirstExec); a `caller` fallback already entered
    const fired = rt.startBlock(entryBlock, { entered: r?.via === 'caller' });
    // FireScript only QUEUES; the arm lands before the first tick — the same
    // load-then-run order `resumePosition` uses for the save lane (@0x10c4f8
    // precedents above). The lock byte is FALSE: the crossing is a fresh
    // map-load leg (@0x14f0d8 SetNewGame reopens +0x24 before LoadField).
    if (fired?.status === 'fired') {
      if (r?.via === 'caller') rt.session.setInGameState?.(1);
      if (rt.mapEdge) rt.session.loadDefOffset(rt.mapEdge.bandOfBlock(entryBlock), false);
    }
    return fired;
  }

function rop5PlayWorldMapSet15CardSets(rt, sets) {
  const sheet = rt.tables?.sheets?.SET_15;
  if (!sheet?.rows || !Number.isInteger(sheet.count) || !Number.isInteger(sheet.stride)) return;
  if (sheet.stride < 14) return;
  try {
    const view = sheet.rows instanceof ArrayBuffer
      ? new DataView(sheet.rows)
      : new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    for (let r = 0; r < sheet.count; r += 1) {
      const at = r * sheet.stride + 12;
      if (at + 2 > view.byteLength) break;
      const setNo = view.getInt16(at, true);
      if (Number.isInteger(setNo) && setNo >= 0) sets.add(setNo);
    }
  } catch { /* expected: malformed SET_15 keeps the shipped card sets */ }
}

function rop5PlayWorldMapCardSets(rt, model = null) {
  const sets = new Set();
  for (let setNo = 424; setNo <= 445; setNo += 1) sets.add(setNo);
  rop5PlayWorldMapSet15CardSets(rt, sets);
  const entries = Array.isArray(model?.entries) ? model.entries : [];
  for (const entry of entries) {
    if (Number.isInteger(entry?.pinSpriteSet) && entry.pinSpriteSet >= 0) sets.add(entry.pinSpriteSet);
  }
  return sets;
}

export function rop5PlayPrefetchWorldMap(rt, model = null) {
  const mount = rt?.mount;
  if (!mount) return;
  mount.requestSet?.(422);
  mount.requestSet?.(423);
  for (let i = 0; i < 10; i += 1) mount.requestImage?.(465, i);
  for (const setNo of rop5PlayWorldMapCardSets(rt, model)) mount.requestSet?.(setNo);
  rt.worldMapParkPrefetched = true;
}

function rop5PlayHookWorldMapPrefetch(rt) {
  const apply = rt.applyWorldMapEvent;
  if (typeof apply !== 'function' || apply.rop5WorldMapPrefetch === true) return;
  const wrapped = (event) => {
    const result = apply.call(rt, event);
    if (rt.worldMapPark) {
      rt.worldMapParkPrefetched = false;
      const view = rt.router?.vmViewOf?.('worldmap') ?? null;
      rt.prefetchWorldMap(view);
    }
    return result;
  };
  wrapped.rop5WorldMapPrefetch = true;
  rt.applyWorldMapEvent = wrapped;
}

export function rop5BindPlayMap(rt) {
  rt.prefetchWorldMap = rop5PlayPrefetchWorldMap.bind(null, rt);
  rop5PlayHookWorldMapPrefetch(rt);
  rt.mountFieldBytes = rop5PlayMountFieldBytes.bind(null, rt);
  rt.failFieldLoad = rop5PlayFailFieldLoad.bind(null, rt);
  rt.requestField = rop5PlayRequestField.bind(null, rt);
  rt.mapBandOf = rop5PlayMapBandOf.bind(null, rt);
  rt.loadStateMap = rop5PlayLoadStateMap.bind(null, rt);
  rt.armPosBandBase = rop5PlayArmPosBandBase.bind(null, rt);
  rt.runMapFirstExec = rop5PlayRunMapFirstExec.bind(null, rt);
  rt.posLanesOf = rop5PlayPosLanesOf.bind(null, rt);
  rt.resumePosition = rop5PlayResumePosition.bind(null, rt);
  rt.continueChapter = rop5PlayContinueChapter.bind(null, rt);
  rt.introRowChapter = rop5PlayIntroRowChapter.bind(null, rt);
  rt.introStartUp = rop5PlayIntroStartUp.bind(null, rt);
  rt.introCloseProc = rop5PlayIntroCloseProc.bind(null, rt);
  rt.crossChapter = rop5PlayCrossChapter.bind(null, rt);
  rt.enterChapter = rop5PlayEnterChapter.bind(null, rt);
}
