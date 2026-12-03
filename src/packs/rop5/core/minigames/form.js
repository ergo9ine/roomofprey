/** Minigame form placement delegating directly to `roP5AnchoredLayout` (`ui/coords.js`). */
import { roP5AnchoredLayout } from '../../ui/coords.js';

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

export function roP5MinigameDim(width, height, alpha = 0.5, role = 'minigame-dim') {
  return { kind: 'rect', stage: 'uiOverlay', role,
    el: { color: 0xff000000, alpha, box: { x: 0, y: 0, w: width, h: height } } };
}
