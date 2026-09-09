/** RoP6 (회색도시 2) FIELD TAP — screen point -> object -> the session verb.
 *
 * Job rop6-ui2 / P6-AD. The story lane (a77406f) stops where the engine's next
 * fire is a FIELD TAP: `cSlmObj_Field::InputProc @0x1acad8` -> tail
 * `__InputProc_Collision @0x1ac9ac` (`.analysis/rop6/audit/AD-ui2.md`). This
 * module owns ONLY the tap side of that chain: the geometry comes from
 * `roP6FieldTapResolve` in `src/render/rop6/field.js` (child HitTest
 * @0x1aaf58/@0x1ad67c, record uid @0x1ad6c6, real box via GetRect
 * @0x1ad438 with the engine's own 15 px finger pad @0x1ad69e/@0x1ad6aa), and
 * the FIRE belongs to the session verb P6-AC ships under the agreed
 * signature `session.fieldTap({ objectId }) -> { scriptId }` (or a named
 * refusal) — the object's script number is `s32 [record+0x2c]`
 * (`cSlmObj_EventableBase::GetScriptNumber @0x1ad58c`), gated by
 * `IsHasEvent @0x1ad578` (flags bit12 AND scriptNum != -1) and the signed
 * `>= 0` test of the fire leg (@0x1aca70). `RunEventScript(scriptNum, 0)`
 * @0x1aca80 -> @0x17799c fires `scriptNum + [ev+4]` (W-story: the defOffset
 * add is caller-bool-gated, arg2=0 -> add). This layer NEVER fires anything
 * itself and never resolves a verdict.
 *
 * Missing-verb discipline: while P6-AC's verb is absent this returns the
 * named refusal `rop6-ui-field-tap-verb-missing` with the resolved object —
 * it never throws at the caller.
 *
 * @module ui/rop6/fieldtap
 */
import { roP6FieldTapResolve } from '../../render/rop6/field.js';

/** Agreed contract with P6-AC (round-6 brief): the session exposes
 *  `fieldTap({ objectId })` and answers the fired script id, or a named
 *  refusal. Never throw at a missing/partial verb. */
export const ROP6_FIELDTAP_CONTRACT = Object.freeze({
  verb: 'session.fieldTap',
  arg: '{ objectId } (the record uid, u16 @rec+0x0e)',
  returns: '{ scriptId } the id handed to Event::RunEventScript(id, 0) @0x1aca80, or { refusal }',
  cite: 'GetScriptNumber @0x1ad58c (s32 rec+0x2c); IsHasEvent @0x1ad578; fire leg @0x1aca70-@0x1aca80',
});

export function roP6FieldTap({ session, view, x, y, isVisible } = {}) {
  if (!view || !Array.isArray(view.objects)) {
    return { fired: null, refusal: 'rop6-ui-field-tap-no-view', why: 'needs a createRoP6FieldView result' };
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { fired: null, refusal: 'rop6-ui-field-tap-bad-point', why: `(${String(x)}, ${String(y)})` };
  }
  const res = roP6FieldTapResolve(view, { x, y }, { isVisible });
  if (!res.resolved) {
    return { fired: null, ...res, cite: 'ContainerBase::HitTest @0x1aaf58 walks children, all miss -> -1 @0x1aaf86' };
  }
  if (!res.fires) {
    return { fired: null, ...res };
  }
  if (!session || typeof session.fieldTap !== 'function') {
    return {
      fired: null,
      resolved: res.resolved,
      scriptId: res.scriptId,
      refusal: 'rop6-ui-field-tap-verb-missing',
      why: 'P6-AC session.fieldTap({objectId}) is the fire lane; this layer never fires',
      contract: ROP6_FIELDTAP_CONTRACT,
    };
  }
  const out = session.fieldTap({ objectId: res.resolved.uid });
  return { fired: out ?? null, resolved: res.resolved, scriptId: res.scriptId };
}
