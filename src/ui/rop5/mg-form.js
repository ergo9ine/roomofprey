/** Minigame form placement, cflUiPanel::OnParentResize @0x19c9b8.
 * The panel's record +0x11 supplies two pairs of anchor bits per axis.
 * 0x44 adds half the parent size to BOTH authored coordinates (including
 * positive coordinates); 0x11 stretches both axes. ScreenX/Y then sum
 * ancestors @0x19b221/0x19b235. One design unit is one surface pixel.
 */
export function roP5MinigameLayout(form, width = form.header.w, height = form.header.h) {
  const rects = new Map();
  const parents = new Map();
  const axis = (pos, size, parentSize, start, end) => {
    if (start === 1) pos += Math.trunc(parentSize / 2);
    else if (start === 2) pos = parentSize - pos - size;
    else if (start === 3) pos = Math.trunc(parentSize / 2) - pos - size;
    if (end === 1) size = parentSize - pos;
    else if (end === 2) size = Math.trunc(parentSize / 2) - pos;
    return [pos, size];
  };
  const walk = (c, parent, pr) => {
    const flags = c.tail?.UNKNOWN_HEAD_S8 ?? 0;
    const [x, w] = axis(c.x, c.w, pr.w, (flags >>> 6) & 3, (flags >>> 4) & 3);
    const [y, h] = axis(c.y, c.h, pr.h, (flags >>> 2) & 3, flags & 3);
    const rect = { x: pr.x + x, y: pr.y + y, w, h };
    rects.set(c, rect);
    parents.set(c, parent);
    for (const child of c.children) walk(child, c, rect);
  };
  for (const child of form.children) walk(child, null, { x: 0, y: 0, w: width, h: height });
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
