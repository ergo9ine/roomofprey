/** Minigame form placement delegating directly to `roP5AnchoredLayout` (`ui/coords.js`). */
import { roP5AnchoredLayout } from '../coords.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../sprite-anim.js';

export function roP5MinigameLayout(form, width = form.header.w, height = form.header.h) {
  const rects = roP5AnchoredLayout(form, width, height);
  const parents = new Map();
  const walk = (c, parent) => {
    parents.set(c, parent);
    for (const child of c.children ?? []) walk(child, c);
  };
  for (const child of form.children) walk(child, null);
  return { rects, parents, reg: form.regOrder.map((c) => rects.get(c)) };
}

/** Native cGameSprite::GetAreaData @0x192afc: cut bytes 9..11 index areas. */
export function roP5SpriteArea(set, dataIndex, cutIndex, areaIndex) {
  const cut = set?.spriteDatas?.[dataIndex]?.cuts?.[cutIndex];
  const index = cut && [cut.unknown9, cut.unknown10, cut.unknown11][areaIndex];
  const raw = set?.areas?.[index]?.raw;
  if (!raw || index === 255) return null;
  const view = new DataView(Uint8Array.from(raw).buffer);
  return { x: view.getInt16(0, true), y: view.getInt16(2, true),
    w: view.getInt16(4, true), h: view.getInt16(6, true) };
}

export function roP5MinigameSprite(setNo, dataIdx, cutIdx, x, y, role) {
  return { kind: 'sprite', stage: 'uiOverlay', role, x, y,
    sprite: { setNo, dataIdx, cutIdx } };
}

/** Attach a container clip rect to a fresh sprite op (scene painter honours
 *  `op.clip`); callers keep the 6-parameter sprite constructor. */
export function rop5MinigameSpriteClip(op, clip) {
  if (op && clip) op.clip = clip;
  return op;
}

/** Staged SET_263 cancel-button clip durations (`1_263.bin`): intro data 1
 *  (7 cuts, all duration 0), static data 0 (20 cuts, cut 0 held 20 ticks =
 *  21 NextCut steps, the rest duration 0), outro data 2 (13 cuts, all 0).
 *  The cancel element is a form sprite ticking once per form draw from
 *  Run, so its cut is the NextCut walk over intro+static durations — at
 *  45 draws: 7 intro steps, then 38 static steps landing on cut 18. */
export const ROP5_CANCEL_DURATIONS = Object.freeze({
  intro: Object.freeze([0, 0, 0, 0, 0, 0, 0]),
  static: Object.freeze([20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  outro: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
});

/** Walk `NextCut @0x192977` over a staged duration table for `steps` calls. */
export function rop5CutWalk(durations, steps) {
  const list = Array.isArray(durations) && durations.length > 0 ? durations : [0];
  const data = { cuts: list.map((duration) => ({ duration })), cutCount: list.length };
  let anim = freshRoP5Anim(0);
  const n = Number.isFinite(steps) ? Math.max(0, Math.trunc(steps)) : 0;
  for (let i = 0; i < n; i += 1) anim = describeRoP5NextCut(data, anim).state;
  return anim.cutIdx;
}

/** Cancel-cluster element at `frames` form draws since Run (intro -> static). */
export function rop5CancelAnimAt(frames) {
  const t = Number.isFinite(frames) ? Math.max(0, Math.trunc(frames)) : 0;
  if (t < ROP5_CANCEL_DURATIONS.intro.length) return { dataIdx: 1, cutIdx: t };
  return { dataIdx: 0, cutIdx: rop5CutWalk(ROP5_CANCEL_DURATIONS.static, t - ROP5_CANCEL_DURATIONS.intro.length) };
}

/** Outro clip cut after `steps` draws in the closing state. */
export function rop5CancelOutroCut(steps) {
  return rop5CutWalk(ROP5_CANCEL_DURATIONS.outro, steps);
}

export function roP5MinigameDim(width, height, alpha = 0.5, role = 'minigame-dim') {
  return { kind: 'rect', stage: 'uiOverlay', role,
    el: { color: 0xff000000, alpha, box: { x: 0, y: 0, w: width, h: height } } };
}
