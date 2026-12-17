// Pack 6 play-loop field lane: record load/show holds, field taps and
// pans, live objects and scene view, moved out of the factory onto `rt`.
import { createRoP6FieldView, roP6FieldTapResolve, roP6FieldCameraFocus, roP6FieldLiveObject, roP6FieldSpriteAreas } from '../render/field.js';
import { roP6CostumeLayerSet } from '../render/costume.js';
import { freshRoP6Fan } from '../render/field-animation.js';


// [p6-FA] the retarget END STATE per (shown field, uid) — cSlmObj_Sprite::ChangeMotion
// @0x203b70 (vtbl+0x48 @0x20441c via cSlm::SetEvent_ChangeObjectMotion @0x2043f8):
//  a <= 1 (`cmp r6,#1; ble` @0x203b8c): kind != 0 -> Show(1) (vtbl+0x28 =
//  cSlmObj_Base::Show @0x200d00, `strb r1,[r0,#0x10]`) + SetSpriteAction(b) ->
//  SetActionIndex @0x24db94 (@0x203bfa-0x203c0a); kind 0 -> Show(0) (@0x203bf0).
//  a > 1 (timed, rate 100/a @0x203baa-0x203bb6): kind 2 cross-fades to SetSprite(set,
//  b) (@0x203c4c; swap @0x203498-0x2034ae), kind 1 SetSpriteAction(b) + alpha 0->100
//  (@0x203c82, @0x2037ac), kind 0 alpha 100->0 then Show(0) (@0x203798-0x2037a0);
//  the timed legs leave Show alone. Motion b out of range draws NOTHING (ChangeAction
//  @0x1f4206-0x1f4212 refuses -> the fresh sprite keeps -1, Draw @0x24de20; SetActionIndex
//  keeps b and GetCutCount @0x24ddf0-f2 answers 0 -> Draw @0x24de28 returns).
//  The live object is the SHOWN field's (GetSLMObject @0x204402), so the key carries
//  the field number (uids repeat across maps). [p6-FAN] the fade ramp IS
//  modelled now (fanByUid below, stepped in guest ticks); taps AND paint read
//  the live object, closing rop6-fa-hit-fade-timing.
function rop6LoopObjKey(rt, uid) {
  const fs = rt.session.fieldState();
  return `${fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : -1}:${uid}`;
}
function rop6LoopFanOf(rt, uid, motion) {
  const k = rt.objKey(uid);
  let f = rt.fanByUid.get(k);
  if (!f) {
    f = freshRoP6Fan(Number.isInteger(motion) ? motion : 0);
    rt.fanByUid.set(k, f);
  }
  return f;
}
// [p6-FA] MF4: the runtime object (field.js roP6FieldLiveObject) = the live
// object for the SHOWN field: Show(0/1) -> visible, the PAINT motion ([p6-FAN]
// fan.motion: pre-swap during a kind-2 fade — HitTest reads [obj+0x48]
// @0x203e54, closing rop6-fa-hit-fade-timing), the live cut/alpha, and the
// in-flight second layer. Draw and HitTest @0x203e54 read it, never the record.
function rop6LoopLiveOf(rt, o) {
  if (!o || o.kind !== 'sprite' || !Number.isInteger(o.uid)) return null;
  const m = rt.objMotionsByUid.get(rt.objKey(o.uid));
  const fan = rt.fanByUid.get(rt.objKey(o.uid));
  if (!m && !fan) return null;
  const out = { visible: m ? m.visible : undefined, motion: fan ? fan.motion : m.motion };
  if (fan) {
    out.cut = fan.cut;
    out.alpha = fan.alpha;
    if (fan.second) out.fade2 = { motion: fan.second.motion, cut: fan.second.cut, alpha: fan.second.alpha };
  }
  return out;
}
/** [p6-FA] MF4: the shown field's eventable objects as the device resolves them NOW, in
 *  table order (ContainerBase::HitTest walks the vector; the FIRST uid match wins like
 *  FindChildObject). Triggers keep the record rule. A firing SPRITE (bit12 + script >= 0)
 *  is listed iff its live object is visible ([obj+0x10], HitTest @0x203e5a) and the live
 *  action's LIVE cut has an area ([p6-FAN] GetAreaData reads [spr+6] @0x24de60) — so
 *  4121's retarget drops map 4 uid 12 and 6054's adds map 6 uid 14 (a record-state
 *  never-hit sprite). A sprite whose set the host has not resolved keeps its
 *  record-state membership (rop6FieldRecord's ROP6_SPRITE_NEVER_HIT census) unless it
 *  is live-hidden. null = no field view. */
function rop6LoopLiveEventables(rt) {
  if (!rt.fieldView || !Array.isArray(rt.fieldView.objects)) return null;
  const fs = rt.session.fieldState();
  if (!fs.loaded || !rt.fieldView.header || rt.fieldView.header.uid !== fs.fieldNo) return null; // the view must be the shown field's
  const out = [];
  for (const o0 of rt.fieldView.objects) {
    if ((o0.kind !== 'sprite' && o0.kind !== 'trigger') || o0.scriptNum === null || o0.scriptNum === undefined) continue;
    if (!o0.eventFlag || (o0.scriptNum | 0) < 0) continue;
    if (o0.kind === 'sprite') {
      const o = roP6FieldLiveObject(o0, rt.liveOf);
      if (!o.visible) continue;
      const set = rt.sprites && typeof rt.sprites.get === 'function' ? rt.sprites.get(o.setNo) : null;
      if (set && Array.isArray(set.spriteDatas)) {
        if (roP6FieldSpriteAreas(o, rt.sprites, rt.fieldView.zoom).rects.length === 0) continue;
      } else if (rt.ROP6_SPRITE_PERM_NEVER_HIT_SET.has(`${fs.fieldNo}:${o0.uid}`)) continue;
    }
    out.push({ uid: o0.uid, scriptNo: o0.scriptNum | 0 });
  }
  return out;
}
/** The map id a ShowField moment must have resident before it fires: the
 *  armed map (lastMap, Map+8 @0x15f318 / @0x176428 / @0x17644e) when it is
 *  not the shown field — else null (nothing to await). With NO field shown
 *  at all there is no ShowField transition to await (a pre-field walk has
 *  no host fetch by construction — the browser always shows field 1 before
 *  any cross), so the round-6 stale leg fires immediately, exactly as before.
 *  [P6-C04] with opts.holdUnshownField (the host's record lane) the no-field
 *  case also names lastMap, so that first show holds for record and art like
 *  every other. */
function rop6LoopShowFieldNeededMap(rt) {
  if (rt.lastMap === null) return null;
  const fs = rt.session.fieldState();
  if (!fs.loaded) return rt.holdUnshownField ? rt.lastMap : null; // [P6-C04] the host lane holds the first show too
  if (fs.fieldNo === rt.lastMap) return null;
  return rt.lastMap;
}
function rop6LoopNoteRecordRefused(rt, map, why) {
  if (Number.isInteger(map) && map >= 0 && !rt.fieldRecords.has(map)) rt.fieldLoadFailures.set(map, { part: 'record', why: String(why).slice(0, 160), frame: rt.frame });
}
function rop6LoopClearRecordFailure(rt, map) {
  const f = rt.fieldLoadFailures.get(map);
  if (f && f.part === 'record') rt.fieldLoadFailures.delete(map);
}
/** [P6-C04] THE LOAD-READY POLICY: one predicate for the tick's owed moment, the
 *  mapFirstScript verb and the host's entry pump. A ShowField moment for `map` may
 *  fire only when its record is resident (fieldRecords; cSlm::CreateField @0x2048a8
 *  returns NULL for a map absent from the record tree, @0x20494a) AND the host reports
 *  its art resident (artIsReady; the device loads the sets inside the same call,
 *  @0x203aaa/@0x203ab4, and the pixels at the first GetImage @0x24badc).
 *  Returns { map, record, art, ready, failure }: record 'resident'|'pending'|'failed';
 *  art 'resident'|'pending'|'failed', null while the record is not resident; failure
 *  { part, why, frame } | null. Asking about the art runs the host predicate (which is
 *  the host's own re-request lane). */
function rop6LoopFieldLoadState(rt, map) {
  if (!Number.isInteger(map) || map < 0) return { map, record: 'pending', art: null, ready: false, failure: null, refusal: `rop6-field-no-invalid:${String(map)}` };
  const fail = rt.fieldLoadFailures.get(map) ?? null;
  const entry = rt.fieldRecords.get(map);
  if (!entry) {
    const f = fail && fail.part === 'record' ? { ...fail } : null;
    return { map, record: f ? 'failed' : 'pending', art: null, ready: false, failure: f };
  }
  if (rt.artIsReady({ kind: 'field', map, bytes: entry.bytes })) {
    if (fail) rt.fieldLoadFailures.delete(map); // the art landed: its verdict is over
    return { map, record: 'resident', art: 'resident', ready: true, failure: null };
  }
  const f = fail && fail.part === 'art' ? { ...fail } : null;
  return { map, record: 'resident', art: f ? 'failed' : 'pending', ready: false, failure: f };
}
/** [P6-C04] One held tick of the owed ShowField moment (the tick's only hold leg):
 *  nothing fires and the arm stays armed (peeked, never consumed). A recorded loader
 *  failure, or a hold past ROP6_FIELD_HOLD_FRAMES ticks, is REPORTED on the refusal
 *  surface (status 'seam', refusal { kind: 'load', name, map, part, recoverable: true });
 *  the hold goes on, and the tick the record and the art are both resident fires the
 *  SAME target's band (the target is Map+8 = lastMap; no caller can name another). */
function rop6LoopHoldShowFieldMoment(rt, need, ld) {
  const art = ld.record === 'resident';
  const part = art ? 'art' : 'record';
  if (!(rt.fieldHold && rt.fieldHold.map === need && !!rt.fieldHold.art === art)) rt.fieldHold = art ? { map: need, frames: 0, art: true } : { map: need, frames: 0 };
  rt.fieldHold.frames += 1;
  if (art) rt.artHolds.field += 1;
  delete rt.fieldHold.failed;
  delete rt.fieldHold.overdue;
  const out = { block: rt.block, frame: rt.frame, holdField: need, holdFrames: rt.fieldHold.frames, ...(art ? { holdArt: true } : {}) };
  if (ld.failure || rt.fieldHold.frames > rt.ROP6_FIELD_HOLD_FRAMES) {
    if (ld.failure) rt.fieldHold.failed = { part: ld.failure.part, why: ld.failure.why };
    else rt.fieldHold.overdue = true;
    rt.status = 'seam';
    rt.refusal = ld.failure
      ? { kind: 'load', name: `rop6-field-load-failed:${need}:${part}`, map: need, part, recoverable: true, why: `the host could not load map ${need}'s ${part}${ld.failure.why ? ` (${ld.failure.why})` : ''}; the ShowField moment stays owed (arm armed, nothing fired) and fires map ${need}'s band once the ${part} is resident; retryFieldLoad(${need}) re-asks the same target` }
      : { kind: 'load', name: `rop6-field-load-timeout:${need}:${part}`, map: need, part, recoverable: true, why: `map ${need}'s ${part} is still not resident after ${rt.fieldHold.frames - 1} held guest ticks; the device never waits (Map::ShowField @0x1c9084 loads synchronously), so the port keeps holding and fires nothing until it lands` };
    rt.publishPrint();
    return { status: 'seam', ...out, refusal: rt.refusal };
  }
  rt.publishPrint();
  rt.status = 'running';
  return { status: 'running', ...out };
}
/** [P6-C04] The host's loader verdict for map `map`: its record (part 'record') or its
 *  art (part 'art') failed to fetch or decode. Recoverable by design: a held moment for
 *  that map reports it (rop6-field-load-failed) and keeps its arm; the asset landing,
 *  or retryFieldLoad(map), clears it. A record verdict for a resident record is refused.
 *  DELIBERATE DEVIATION for 'art' (the plan's recoverable-failure rule, design §0.3 item 8):
 *  the device draws the field without a sprite whose set failed (`cbnz r0` @0x203ab8) or a
 *  part whose image failed (GetImage NULL @0x24bb20-26) and still fires the band; the port
 *  holds instead and fires the same target once the art lands. */
function rop6LoopFieldLoadFailed(rt, map, { part = 'record', why = '' } = {}) {
  if (!Number.isInteger(map) || map < 0) return { recorded: false, refusal: `rop6-field-no-invalid:${String(map)}` };
  if (part !== 'record' && part !== 'art') return { recorded: false, refusal: `rop6-field-load-part-invalid:${String(part)}` };
  if (part === 'record' && rt.fieldRecords.has(map)) return { recorded: false, map, part, refusal: `rop6-field-record-resident:${map}` };
  rt.fieldLoadFailures.set(map, { part, why: String(why ?? '').slice(0, 160), frame: rt.frame });
  return { recorded: true, map, part, held: !!(rt.fieldHold && rt.fieldHold.map === map) };
}
/** [P6-C04] The host re-asks the SAME target after a failure or an overdue report: the
 *  verdict clears and the hold restarts its overdue count. The moment can still only fire
 *  Map+8's band (lastMap); the caller names no target. */
function rop6LoopRetryFieldLoad(rt, map = rt.fieldHold ? rt.fieldHold.map : null) {
  if (!Number.isInteger(map) || map < 0) return { cleared: false, refusal: `rop6-field-no-invalid:${String(map)}` };
  const cleared = rt.fieldLoadFailures.delete(map);
  const held = !!(rt.fieldHold && rt.fieldHold.map === map);
  if (held) { rt.fieldHold.frames = 0; delete rt.fieldHold.failed; delete rt.fieldHold.overdue; }
  return { cleared, map, held };
}
/** [P6-C04] While a ShowField moment is held the device frame is blocked inside the load:
 *  IngameEvent::Proc's arm 1 -> SetIngameState(6) @0x1b626a -> LoadIngameState @0x1c8e3a ->
 *  Map::ShowField @0x1c8cfe -> RunMapFirstScript @0x1c90d6 is ONE synchronous chain, so no
 *  input pass runs between the drain and the band fire. No verb may fire or arm another
 *  script on the old field meanwhile: it would run before the owed band, and the band
 *  would then cut it short (fieldScreenTap's [p6-FA] MF3 rule, extended to every firing verb). */
function rop6LoopHeldVerbRefusal(rt, verb) {
  if (!rt.fieldHold) return null;
  return { refusal: `rop6-verb-held:${verb}:${rt.fieldHold.map} (the ShowField load blocks the frame: Map::ShowField @0x1c9084 runs to RunMapFirstScript @0x1c90d6 inside one IngameMain::Run)`, held: rt.fieldHold.map };
}
function rop6LoopMakeFieldView(rt, entry) {
  // AH handoff: the render/field.js view over the SAME record bytes; the
  // host's `sprites` map (setNo -> parsed set, incl. set 135 for the ring's
  // life) rides through. A malformed view leaves the SESSION lanes intact —
  // the bytes already passed the session reducer. [p6-AO round 13 step b]
  // the viewport is the DESIGN size (PP: a 390 px live surface widened map 7
  // to maxCam 1146; MoveField @0x2017e8-00 clamps against the 1280 viewBox).
  try { return createRoP6FieldView(entry.bytes, { fieldNo: entry.rec.fieldNo, viewW: rt.ROP6_DESIGN_SIZE.w, viewH: rt.ROP6_DESIGN_SIZE.h, sprites: rt.sprites }); } catch { return null; }
}
/** Apply a shipped `slm.png/1_<index>.bin` record to the session as map
 *  `fieldNo` (arms the band like Map::ShowField @0x177ac4-@0x177ad4 — ONLY
 *  while unlocked). [p6-ID] index = createRoP6SlmResolver(0.bin).fileOf(id). */
function rop6LoopLoadFieldBytes(rt, bytes, fieldNo) {
  if (!(bytes instanceof Uint8Array)) return { refusal: 'rop6-field-bytes-required (pass the Uint8Array of the record createRoP6SlmResolver names for this map id)' }; // [p6-ID]
  if (!Number.isInteger(fieldNo) || fieldNo < 0) return { refusal: `rop6-field-no-invalid:${String(fieldNo)}` };
  let rec;
  try {
    rec = rt.rop6FieldRecord(bytes, fieldNo); // field.js fails CLOSED (RoP6FieldError); the loop names it, never throws
  } catch (err) {
    const refusal = `rop6-field-record-invalid:${err?.message ?? err}`;
    rt.noteRecordRefused(fieldNo, refusal); // [P6-C04] a held moment for this map reports it (recoverable)
    return { refusal };
  }
  const r = rt.session.loadField(rec);
  if (!r.refusal) {
    rt.clearRecordFailure(fieldNo); // [P6-C04] resident now: a record verdict is over
    rt.shownMaps.add(fieldNo);
    rt.fieldRecords.set(fieldNo, { bytes, rec });
    rt.lastSwap = { fieldNo, band: rec.band };
    // [p6-AO] AH handoff applied: the loop keeps the field.js VIEW over the
    // same record (live real rects via the pinned parent fold, hit bands,
    // the ring lane). The host's set map rides `opts.sprites`; without set
    // 135 the ring stays life-null (field.js names it) — never a crash.
    rt.fieldView = rt.makeFieldView({ bytes, rec });
    rt.shownVia = 'direct'; // [p6-FA] MF3: no ShowField moment held this field's art (the host's paint waits instead)
    rt.seedFansForSwap(fieldNo, false); // [p6-KFAN21] fresh clocks (between ticks: the next fanTick precedes the first paint)
  }
  return r;
}
/** [p6-AO] Register a shipped record WITHOUT showing it. The engine's
 *  `cSlm::LoadResourceData @0x1af740` loads the whole field table at boot —
 *  all `ROP6_SLM_FIELD_COUNT` 542 records live in the manager (`0.bin u32@0`
 *  — [p6-AS step 3] the old "names at +0x880 @0x1af78e" cite was wrong per
 *  gate AV1l: @0x1af78e is `ldr r3,[r6]`, no 0x880 immediate in that
 *  function) — so a ChangeMap cross can only ever show a RESIDENT record.
 *  This verb is that residency; the session lanes stay untouched until the
 *  ShowField moment swaps them (the owed-crossFire leg).
 *  [P6-C04] a refused record (bad bytes for this map id) is recorded as a
 *  recoverable verdict for the held moment; a valid one clears it. */
function rop6LoopPreloadFieldBytes(rt, bytes, fieldNo) {
  if (!(bytes instanceof Uint8Array)) return { refusal: 'rop6-field-bytes-required (pass the Uint8Array of the record createRoP6SlmResolver names for this map id)' }; // [p6-ID]
  if (!Number.isInteger(fieldNo) || fieldNo < 0) return { refusal: `rop6-field-no-invalid:${String(fieldNo)}` };
  if (rt.fieldRecords.has(fieldNo)) return { resident: true, already: true, fieldNo };
  let rec;
  try {
    rec = rt.rop6FieldRecord(bytes, fieldNo); // fail-closed, named
  } catch (err) {
    const refusal = `rop6-field-record-invalid:${err?.message ?? err}`;
    rt.noteRecordRefused(fieldNo, refusal); // [P6-C04] a held moment for this map reports it (recoverable)
    return { refusal };
  }
  rt.fieldRecords.set(fieldNo, { bytes, rec });
  rt.clearRecordFailure(fieldNo); // [P6-C04] resident now: a record verdict is over
  return { resident: true, fieldNo, band: rec.band, objects: rec.objects.length };
}
/** [p6-AO] The one ShowField record-swap leg, shared by tick's owed-cross
 *  moment and the mapFirstScript verb (both are only reachable BEHIND
 *  Map::ShowField @0x177ae6 in the engine): if an armed map (lastMap, the
 *  Map+8 @0x15f318 store the k:'map' event carries — or the EpiGoal arm's
 *  Map+8 @0x176428/@0x17644e) is NOT the session's current field and its
 *  record is resident, apply it: arms the record band while unlocked
 *  (@0x177ac4 cbnz; @0x177ad2 ldr [r3,#0x20]; @0x177ad4 SetScriptOffset),
 *  and follows the live field view. true = swapped. */
function rop6LoopShowFieldSwap(rt, fromTick = false) {
  if (rt.lastMap === null) return false;
  const fs = rt.session.fieldState();
  if (fs.loaded && fs.fieldNo === rt.lastMap) return false;
  const pend = rt.fieldRecords.get(rt.lastMap);
  if (!pend) return false;
  const sw = rt.session.loadField(pend.rec);
  if (sw.refusal) return false;
  rt.shownMaps.add(rt.lastMap);
  rt.fieldView = rt.makeFieldView(pend);
  rt.shownVia = 'moment'; // [p6-FA] MF3: the moment held until the host reported this field's art resident
  rt.lastSwap = { fieldNo: rt.lastMap, band: pend.rec.band };
  rt.seedFansForSwap(rt.lastMap, fromTick === true); // [p6-KFAN21] fresh clocks (mid-tick: this tick paints them)
  return true;
}
/** The collision tap from the object id inward: uid -> GetScriptNumber
 *  (record u32@+0x2c @0x1ad58d, gated @0x1ad579) -> RunEventScript(no, 0)
 *  @0x1aca80 fires no + [Event+4]; the loop chases the fired id. */
function rop6LoopFieldTap(rt, opts = {}) {
  const holdStop = rt.heldVerbRefusal('field-tap'); // [P6-C04]
  if (holdStop) return { fired: null, ...holdStop };
  const r = rt.session.fieldTap({ ...opts, objects: rt.liveEventables() }); // [p6-FA] MF4: the live object list (null = record list)
  if (r.refusal) return r;
  rt.chaseCross(r.fired, `field-tap:${opts.objectId}`);
  return { ...r, block: r.fired, frame: rt.frame };
}
/** [p6-AO] A SCREEN-COORDINATE field tap — the FULL engine leg:
 *  `roP6FieldTapResolve` runs ContainerBase::HitTest @0x1aaf58 (table-order
 *  first hit, the leaf band @0x1ad69e/@0x1ad6aa, sprite live rects
 *  @0x1adfd4) AND arms the touch-effect ring exactly where
 *  `__InputProc_Collision` @0x1aca6c/@0x1aca94/@0x1aca9a/@0x1acaa8/@0x1acabc
 *  arms it; the resolved record uid then feeds the fire lane of
 *  fieldTap above (the fire operand is the RECORD's u32@+0x2c via
 *  GetScriptNumber @0x1ad58d — the AK-gate4 reading of [obj,#0x14] as
 *  PRESS COORDINATE, not script number, is what this leg encodes).
 *  Pan/shake never route into the camera here (AH rule: the camera moves
 *  only through roP6FieldCameraFocus). */
function rop6LoopFieldScreenTap(rt, x, y) {
  if (!rt.fieldView) return { refusal: 'rop6-screen-tap-no-field (loadFieldBytes first — cSlmObj_Field::__InputProc_Collision runs on the SHOWN field)' };
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { refusal: `rop6-screen-tap-bad-point:${String(x)},${String(y)}` };
  // [p6-FA] MF3: during a ShowField hold the device frame is blocked inside the load —
  // no InputProc runs on the OLD field (the touch reaches the next frame's field). The
  // port drops it BY NAME instead of deferring it (rop6-fa-hold-tap-dropped).
  if (rt.fieldHold) return { fired: null, objectId: null, ring: null, refusal: `rop6-screen-tap-held:${rt.fieldHold.map} (the ShowField load blocks the frame)` };
  // [p6-FA] MF4: HitTest @0x203e54 tests the LIVE object (visible byte + live action areas)
  const r = roP6FieldTapResolve(rt.fieldView, { x: x | 0, y: y | 0 }, { sprites: rt.sprites || undefined, live: rt.liveOf });
  const ring = rt.fieldView.touchEffect ? { kind: rt.fieldView.touchEffect.kind, life: rt.fieldView.touchEffect.life } : null;
  if (!r.resolved) return { fired: null, objectId: null, ring, refusal: r.refusal ?? 'rop6-screen-tap-miss' };
  const hit = r.resolved;
  if (!hit.fires) return { fired: null, objectId: hit.uid, ring, refusal: null, noEvent: true };
  const t = rt.session.fieldTap({ objectId: hit.uid, objects: rt.liveEventables() }); // [p6-FA] MF4
  if (t.refusal) return { fired: null, objectId: hit.uid, ring, refusal: t.refusal };
  rt.chaseCross(t.fired, `field-tap:${hit.uid}`);
  return { ...t, objectId: hit.uid, ring, block: t.fired, frame: rt.frame };
}
/** [p6-AO round 13] The field-camera drag-pan — T
 *  `cSlmObj_Field::__InputProc_Drag` @0x201a01 → `__ScrollProc` @0x2018a1.
 *  (dx,dy) is the VIEW displacement in design px and the verb IS
 *  `MoveField(dx,dy)` @0x2017b1 (cam -= d in device sign == port cam += d):
 *  the finger vector negated (content follows the finger — the Y follow is
 *  inline `sb += curY-lastY` @0x201986-90, the X follow sign is the @0x2019f2
 *  fallback `[sp+4]=curX-lastX` added @0x2019cc, the X edge zones push
 *  +/-(200-anchor)/10 @0x2018d0-f6/@0x201958-72 revealing the finger's side).
 *  The clamp window is MoveField's @0x2017e8-00 ([view-field,0] in device
 *  sign == [0,field-view] port-side, 0 when the field is smaller — modelled
 *  by clampRoP6Cam, the single writer below per the AH rule). Scroll-lock
 *  needs no model: `SetFieldScrollLockState` @0x2044d4 and
 *  `IsEnabledScrollLock` @0x201890 have zero T xrefs (dead). Returns the
 *  clamped `{cam:{x,y}}`. */
function rop6LoopFieldPan(rt, dx, dy) {
  if (!rt.fieldView) return { refusal: 'rop6-pan-no-field (loadFieldBytes first — __ScrollProc runs on the SHOWN field)' };
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { refusal: `rop6-pan-bad-delta:${String(dx)},${String(dy)}` };
  const cam = roP6FieldCameraFocus(rt.fieldView,
    rt.fieldView.cam.x + rt.fieldView.viewW / 2 + dx,
    rt.fieldView.cam.y + rt.fieldView.viewH / 2 + dy);
  return { cam: { ...cam } };
}
/** RunMapFirstScript @0x177a28 (the ShowField tail): slot -1 fires the armed
 *  offset as the absolute id (@0x177a70-@0x177a74 — the leg that carries the
 *  hub blocks, which have no op3 caller); an armed slot fires raw and clears.
 *  [p6-AO] Every real reach of RunMapFirstScript is BEHIND Map::ShowField
 *  (@0x177ae6 tail), and ShowField loads the SHOWN map first (@0x177aba) and
 *  arms its record band while unlocked (@0x177ac4-@0x177adc) — so the verb
 *  applies the record swap for the armed map before it reads the slot.
 *  [P6-C04] the verb holds exactly like the owed tick (fieldLoadState): with the armed
 *  map's record or art missing (on either the armed-slot leg or the band leg), it returns
 *  named-pending ({pending, map, record|art: true[, failed]}) and changes nothing; the host
 *  re-runs it when the asset lands. A fire while the tick holds the moment consumes that
 *  moment. ([p6-AS] was: it fired at once, and a record-less band fire was the stale fire.) */
function rop6LoopMapFirstScript(rt) {
  const need = rt.showFieldNeededMap();
  // [P6-C04] THE VERB HOLDS LIKE THE TICK (one load-ready policy, fieldLoadState). The
  // device's ShowField finishes the record and art load before RunMapFirstScript
  // (cSlm::ShowField `bl` @0x1c90aa, the band read @0x1c90c2, the tail @0x1c90d6), so the
  // verb neither swaps nor fires while either is missing: named-pending and side-effect-free
  // ({pending, map, record|art: true[, failed: {part, why}]}; the arm stays armed, no counter
  // moves). The host re-runs the SAME verb once the asset lands ([p6-FA8B] owed entry pump).
  // Both the armed-slot leg (Map+0x18 >= 0 fires RAW @0x1c902c-34) and the band leg
  // (Map+0x18 < 0 @0x1c9060-64) sit inside RunMapFirstScript @0x1c9018, downstream of
  // cSlm::ShowField @0x1c90aa, so both wait for the target record and art.
  if (need !== null) {
    const ld = rt.fieldLoadState(need);
    if (!ld.ready) {
      const part = ld.record === 'resident' ? 'art' : 'record';
      return { pending: true, map: need, [part]: true, ...(ld.failure ? { failed: { part: ld.failure.part, why: ld.failure.why } } : {}), block: rt.block, frame: rt.frame };
    }
  }
  rt.lastExitArm = 0; // [p6-SF2] XS-G10: a Continue/load re-entry resets the one-shot (the startBlock rule — a stale arm must never exit the new scene)
  rt.showFieldSwap(); // the @0x177a94/@0x177aba/@0x177ad2 leg, once per shown map
  const r = rt.session.mapFirstScript();
  if (r.refusal) return r;
  rt.chaseCross(r.fired, r.via);
  // [P6-C04] the verb's fire IS the owed ShowField moment (one Map::ShowField, one
  // RunMapFirstScript, the arm cleared after it, `strb` @0x1b6248): a moment the tick was
  // holding is consumed here, or the next tick would fire the band a second time.
  if (rt.fieldHold) { rt.fieldHold = null; rt.session.consumeIngameArm(); }
  return { ...r, block: r.fired, frame: rt.frame };
}
/** [p6-FAN] gap 4: Continue inside a cover (SetEffect_bySaveData @0x1a6ba4):
 *  an exact snapshot restores exactly (rest AND mid-wipe); a bare level >= 0
 *  coverds (PlayEffect_Coverd @0x1a68dc: instant sub-20 rest); -1/absent =
 *  idle. Never throws (a corrupt carry restores nothing). Exported for the
 *  app's resume hunk (browser Continue reads the save itself). */
function rop6LoopRestoreCoverSnap(rt, pos) {
  try {
    if (!pos || typeof pos !== 'object') return false;
    // A Continue re-shows a FRESH field at the record origin (the device's
    // ShowField makes a fresh object too): no staged nudge survives, and the
    // drift the wipe had banked is gone — device-true for fresh objects.
    rt.coverNudgePending = null;
    if (pos.coverSnap) return rt.coverLane.restore(pos.coverSnap);
    if (pos.cover !== undefined && pos.cover !== null && (pos.cover | 0) >= 0) return rt.coverLane.coverd(pos.cover | 0);
  } catch { /* expected: a corrupt carry restores nothing — never fail the boot over a save */ }
  return false;
}
/** [p6-AO] AM handoff applied — the talk portrait wears the equipped
 *  costume. `EventChar::SetTalkCharCos(int charIdx, int slot) @0x16149c`,
 *  per its bytes: the char table row = manager field 0x30 = enum 13
 *  (SET_13, tables.js registry @0x192632) with stride 16
 *  (`add r3,r3,r8,lsl#4` @0x1614d8), model index = s16@+6 (`ldrsh
 *  [r3,#6]` @0x1614dc -> InitCostumeModel @0x145c54 @0x1614e0); the two
 *  ChangeCostume legs @0x1614f8-@0x16151c take slots 0 (head) / 1 (body)
 *  with `GetCosData(char, slot, 1) @0x151eb9` = buy[slot+2*char] falling
 *  back to wear when buy is -1 (@0x151ef2-@0x151efa); ChangeCostume
 *  @0x1458bc ([p6-AS]: the salvage cited @0x1458fc, +0x40 INSIDE the same
 *  function — the bl targets @0x161500/@0x16151c are the @0x1458bc entry)
 *  stores the idx into the model's selection vector and rebuilds. The LAYER plan
 *  mirrors the ui lane's resolution (`partLink` @0x144b7c drives which
 *  part's costume shows through a layer; a -1 match KILLS the layer
 *  @0x145880/@0x1452a6; per-frame records stay REFUSED — the render/costume
 *  refusals). [p6-AO step b] The armed lane is T246/247/248
 *  (GetCosData-gate skip bne.w @0x19a858, orrs @0x19a856 — AV48 C6:
 *  @0x19a846 is movs r2,#1 / ChangeScriptCos =O244 @0x198ce4 /
 *  ReturnScriptCosData =O245, T16 @0x19a816 — the loop publishes this
 *  from the STORE, never from a block). */
function rop6LoopSetCostumeCatalog(rt, catalog) {
  rt.costumeCatalog = catalog && Array.isArray(catalog.models) ? catalog : null;
  return { attached: !!rt.costumeCatalog };
}
function rop6LoopTalkPortrait(rt) {
  const speaker = rt.published.print?.nameId;
  // [p6-TXT] F04: a speaker >= 100 is the SAME character as speaker % 100
  // (EventChar::CheckSameCharacter theater @0x1b233c: -1 never matches,
  // else a%100 == b%100; callers GetCharPosition @0x1b23a8, DrawNameTag
  // @0x1b2532, DrawTalkChar @0x1b29e8, PrintTextStart @0x1b4e9c).
  // DrawTalkChar draws the PLACED chars and uses the match only for the
  // speaking state, so a variant reaches its char's portrait only while that
  // char is placed (block 8037: two speaker-105 lines precede PLACE(char 5)).
  const variant = Number.isInteger(speaker) && speaker >= 100;
  const charId = variant ? speaker % 100 : speaker;
  if (!Number.isInteger(charId) || charId < 0) return { portrait: null };
  if (variant && !rt.talkPlacementByChar.has(charId)) return { portrait: null, refusal: `rop6-portrait-variant-unplaced-${speaker} (char ${charId} not placed: the device draws only placed chars)` };
  if (!rt.costumeCatalog) {
    return { portrait: null, refusal: 'rop6-portrait-no-catalog (host attaches parseRoP6CostumeCatalog via setCostumeCatalog — SetTalkCharCos @0x16149c)' };
  }
  const s13 = rt.tables?.sheets?.SET_13;
  if (!s13) return { portrait: null, refusal: 'rop6-portrait-no-set13 (SET_13 not staged)' };
  if (charId >= s13.count) {
    return { portrait: null, refusal: `rop6-portrait-name-${charId} (SET_13 rows 0..${s13.count - 1}; @0x1614dc add.lsl#4 has no bounds check — the port refuses)` };
  }
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + charId * s13.stride, s13.stride);
  const modelIdx = dv.getInt16(6, true); // @0x1614dc-@0x1614e0
  const model = rt.costumeCatalog.models.find((m) => m.index === modelIdx);
  if (!model) return { portrait: null, modelIdx, refusal: `rop6-portrait-model-${modelIdx} (no catalog model with that index)` };
  const gs = rt.session.gameSwitch;
  const cosOf = (slot) => {
    // GetCosData @0x151eb9, all legs incl. the -1 errors (same shape the ui
    // store committed): a slot outside the heap arrays (2 i32 per character,
    // SaveCosData @0x151dd6/@0x151de8) answers -1 — the engine's unguarded
    // `add r1,r2,r1,lsl#1` would read past them; the port does not.
    const idx = slot + 2 * charId;
    if (slot < 0 || slot >= 2 || idx >= gs.costume.buy.length) return -1;
    const b = gs.costume.buy[idx] | 0;
    return b === -1 ? (gs.costume.wear[idx] | 0) : b; // @0x151ef2-@0x151efa
  };
  const layers = model.layers.map((l) => ({
    layer: l.index,
    partLink: l.partLink,
    costumeIdx: cosOf(l.partLink),
    baseSet: l.baseSet,
    set: roP6CostumeLayerSet(rt.costumeCatalog, model, l.partLink, cosOf(l.partLink), l.index),
    anchorX: l.anchorX,
    anchorY: l.anchorY,
  }));
  return { portrait: { charId, modelIdx, layers } };
}
/** Build a scene view for the painter: clear, published dialogue text,
 *  the FIELD ops with the touch-ring stepped per draw (AH handoff: hosts
 *  step `roP6FieldStepTouchEffect` per draw — this IS the draw moment;
 *  the ring's life rides set 135 in the host's `sprites` map, and without
 *  it the ring persists to the next arm exactly like the engine's
 *  unknown-cut sprite @0x1ac92e-@0x1ac938), and the costume portrait plan
 *  (AM handoff — static layers from the matched sets; per-frame records
 *  stay refused). */
function rop6LoopPlacedPortraits(rt) {
  const normSpeaker = rt.rop6NormalizedSpeaker(rt.published.print?.nameId);
  return rt.rop6PlacedPortraits(
    rt.sceneFx,
    rt.talkPlacementByChar,
    (id) => rt.talkPlacement(id).y,
    rt.surface,
    (charId) => (rt.published.print?.text && charId === normSpeaker ? rt.talkPortrait() : null),
  );
}
function rop6LoopSceneView(rt) {
  // [p6-TXT] RC2-02 (@0x23ba58/@0x23ac48, @0x1b1994/@0x1b1a00, @0x1b4f16/@0x1b4f20), ring @0x1ab704-@0x1ab716.
  return rt.rop6BuildSceneView(rt.sceneFx, {
    published: rt.published, surface: rt.surface, tables: rt.tables, session: rt.session, measureBytes: rt.measureBytes, fieldView: rt.fieldView, sprites: rt.sprites, liveOf: rt.liveOf, talkPortrait: rt.talkPortrait, placedPortraits: rt.placedPortraits, talentUi: rt.talentUi, timerTutorial: rt.timerTutorial, opts: rt.opts,
  });
}
export function rop6RegisterFieldRt(rt) {
  rt.objKey = (...args) => rop6LoopObjKey(rt, ...args);
  rt.fanOf = (...args) => rop6LoopFanOf(rt, ...args);
  rt.liveOf = (...args) => rop6LoopLiveOf(rt, ...args);
  rt.liveEventables = (...args) => rop6LoopLiveEventables(rt, ...args);
  rt.showFieldNeededMap = (...args) => rop6LoopShowFieldNeededMap(rt, ...args);
  rt.noteRecordRefused = (...args) => rop6LoopNoteRecordRefused(rt, ...args);
  rt.clearRecordFailure = (...args) => rop6LoopClearRecordFailure(rt, ...args);
  rt.fieldLoadState = (...args) => rop6LoopFieldLoadState(rt, ...args);
  rt.holdShowFieldMoment = (...args) => rop6LoopHoldShowFieldMoment(rt, ...args);
  rt.fieldLoadFailed = (...args) => rop6LoopFieldLoadFailed(rt, ...args);
  rt.retryFieldLoad = (...args) => rop6LoopRetryFieldLoad(rt, ...args);
  rt.heldVerbRefusal = (...args) => rop6LoopHeldVerbRefusal(rt, ...args);
  rt.makeFieldView = (...args) => rop6LoopMakeFieldView(rt, ...args);
  rt.loadFieldBytes = (...args) => rop6LoopLoadFieldBytes(rt, ...args);
  rt.preloadFieldBytes = (...args) => rop6LoopPreloadFieldBytes(rt, ...args);
  rt.showFieldSwap = (...args) => rop6LoopShowFieldSwap(rt, ...args);
  rt.fieldTap = (...args) => rop6LoopFieldTap(rt, ...args);
  rt.fieldScreenTap = (...args) => rop6LoopFieldScreenTap(rt, ...args);
  rt.fieldPan = (...args) => rop6LoopFieldPan(rt, ...args);
  rt.mapFirstScript = (...args) => rop6LoopMapFirstScript(rt, ...args);
  rt.restoreCoverSnap = (...args) => rop6LoopRestoreCoverSnap(rt, ...args);
  rt.setCostumeCatalog = (...args) => rop6LoopSetCostumeCatalog(rt, ...args);
  rt.talkPortrait = (...args) => rop6LoopTalkPortrait(rt, ...args);
  rt.placedPortraits = (...args) => rop6LoopPlacedPortraits(rt, ...args);
  rt.sceneView = (...args) => rop6LoopSceneView(rt, ...args);
}
