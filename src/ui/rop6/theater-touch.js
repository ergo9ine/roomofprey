// RoP6 theater production-touch helpers (P6-THM).
//
// Hit oracles per theater form + item-row rects, published on the canvas
// dataset by the [p6-THM] app host hunk. Geometry only: routing stays in
// theater.js (TM owns). Every rect below comes from the shipped blob via
// the live mount (post R11/R12 shifts), never raw-blob geometry (the SW
// walk's artifact: raw centers land on the wrong runtime cells, THM1 S0).
//
// Operative-twin filter: every control name theater.js routes
// (tapTabs/tap43..tap56/tapPopup) contains 'Touch' (verified per handler,
// THM1 S1). The oracle publishes exactly those twins.

/** Name filter for routed touch twins (case-insensitive 'touch'). */
export const ROP6_THM_TOUCH_RE = /Touch/i;

/** Item-list descriptors per screen: list panel + row templates + items. */
export const ROP6_THM_ROW_LISTS = Object.freeze({
  43: Object.freeze({ list: 'm_pnlItemList', templates: ['m_pnlStoryItemBase'], key: 'stories' }),
  44: Object.freeze({ list: 'm_pnlItemList', templates: ['m_pnlSceneItemBase'], key: 'scenes' }),
  45: Object.freeze({ list: 'm_pnlItemList', templates: ['m_pnlStorageItemBase'], key: 'storage' }),
  46: Object.freeze({ list: 'm_pnlItemList', templates: ['m_pnlBoardItemBase'], key: 'board' }),
  48: Object.freeze({ list: 'm_pnlItemList', templates: ['m_pnlSceneItemBase'], key: 'linked' }),
  49: Object.freeze({ list: 'm_pnlItemList', templates: ['m_pnlSceneItemBase'], key: 'unattached' }),
  54: Object.freeze({ list: 'm_pnlItemList', templates: ['m_pnlNormalItemBase', 'm_pnlTalkItemBase'], key: 'scripts' }),
});

function itemsFor(S, key) {
  if (key === 'stories') return S.stories ?? [];
  if (key === 'scenes') return S.scenes ?? [];
  if (key === 'storage') return S.storage ?? [];
  if (key === 'board') return S.board ?? [];
  if (key === 'linked') return S.storyDetail?.scene ?? [];
  if (key === 'unattached') return S.unattached ?? [];
  if (key === 'scripts') return S.scripts ?? [];
  return [];
}

/** Current oracle form id: popup form when modal, else the screen (0/'play' = none). */
export function roP6ThmOracleId(tm) {
  const S = tm.state;
  const id = S.popup ? S.popup.form : S.screen;
  return (id === 'play' || id === 0) ? 0 : id;
}

/** Named touch cells of the current oracle form (design coords, z order).
 *  P6-C36: each name resolves through `tm.touchRect`, so live list forms
 *  publish anchored geometry and hidden real children drop out. */
export function roP6TheaterHitCells(tm) {
  const id = roP6ThmOracleId(tm);
  if (!id) return [];
  const m = tm.mounted.get(id);
  if (!m) return [];
  const out = [];
  for (const e of m.elements) {
    if (!ROP6_THM_TOUCH_RE.test(e.name || '')) continue;
    const r = tm.touchRect(e.name);
    if (!r) continue; // hidden real child / unreachable twin
    out.push({ name: e.name, x: r.x, y: r.y, w: r.w, h: r.h });
  }
  return out;
}

/** Item-row rects of the current screen's list. P6-C36: live list forms
 *  publish their native data rows (item/bg/script/talk) at the container
 *  layout (all data rows, on- and off-screen), keyed by the row's data
 *  index. 45/46 keep the template stamp. */
export function roP6TheaterRowCells(tm) {
  const S = tm.state;
  if (S.popup || S.screen === 'play' || S.screen === 0) return [];
  const view = typeof tm.listView === 'function' ? tm.listView() : null;
  if (view) {
    const kinds = ['item', 'bg', 'script', 'talk'];
    return view.rows
      .filter((r) => kinds.includes(r.kind))
      .map((r) => ({ key: `row${r.dataIndex}`, x: r.rect.x, y: r.rect.y, w: r.rect.w, h: r.rect.h }));
  }
  const desc = ROP6_THM_ROW_LISTS[S.screen];
  if (!desc) return [];
  const m = tm.mounted.get(S.screen);
  if (!m) return [];
  const list = m.elements.find((e) => e.name === desc.list);
  if (!list) return [];
  const items = itemsFor(S, desc.key);
  const rows = [];
  desc.templates.forEach((tplName, ti) => {
    const tpl = m.elements.find((e) => e.name === tplName);
    if (!tpl || tpl.rect.h <= 0) return;
    for (let i = 0; i < items.length; i += 1) {
      rows.push({
        key: `${desc.templates.length > 1 ? `t${ti}-` : ''}row${i}`,
        x: list.rect.x, y: list.rect.y + i * tpl.rect.h, w: list.rect.w, h: tpl.rect.h,
      });
    }
  });
  return rows;
}

/** Dataset strings: { hits, rows } in the name:x,y,w,h;... oracle format. */
export function roP6TheaterOracleStrings(tm) {
  const hits = roP6TheaterHitCells(tm).map((c) => `${c.name}:${c.x},${c.y},${c.w},${c.h}`).join(';');
  const rows = roP6TheaterRowCells(tm).map((r) => `${r.key}:${r.x},${r.y},${r.w},${r.h}`).join(';');
  return { hits, rows };
}
