// @ts-check
/**
 * `SP_GetColX/Y/W/H 0xc9974/0xc9994/0xc99b4/0xc99d4` over a parsed Pack 4
 * sprite definition.
 *
 * The per-action collision cell is the trailer of the first sequence of the
 * LAST sub that holds a sequence (`cae3c` stores it for q == 0 of every sub,
 * the last store wins); the trailer is `[x]` alone when x == 0x7fff and the
 * three other words stay zero (IMem_Allocate 0x614e0 memsets every table).
 *
 * Pure: no render/host dependency, so the cursor hit scan (`check-object.js`)
 * and the object runtime stay inside `core/`.
 */

/** `{x, y, w, h}` of the collision cell of `action`, or null for a definition without the hi flag. */
/** @param {any} def @param {any} action */
export function spriteColRect(def, action) {
  if (!def.flags.hiFlag || def.flags.loFlag) return null;
  const a = def.actions[action];
  if (!a) return null;
  let t = null;
  for (const sub of a.subs) {
    if (sub.seqs.length > 0) t = sub.seqs[0].trailer;
  }
  if (!t) return Object.freeze({ x: 0, y: 0, w: 0, h: 0 });
  return Object.freeze({ x: t[0], y: t[1] ?? 0, w: t[2] ?? 0, h: t[3] ?? 0 });
}
