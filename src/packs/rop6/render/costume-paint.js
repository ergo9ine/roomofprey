/** RoP6 (회색도시 2) Costume (CharacterMenu, form 20) mode paint: chrome +
 * costume strip rows over the device template.
 *
 * The mount (`src/ui/rop6/costume.js`) models the COSTUME tab only (no info
 * list, no tab switching); this plan paints that tab: the content BG, the
 * tab pair (costume Act / info NoAct — flagged assumption: the mount's tab
 * is the device's initial tab), bound lines, arrows, buttons, the rate BG,
 * the char-list arrows, cancel, and the 162x162 strip art when the mount's
 * listing carries it (catalog-fed; the menu router feeds no catalog, so
 * menu-mode rows stay chrome — recorded follow-up, never invented).
 * Head/Body/SlotName/rate strings stay unpainted (provenance + styles
 * unread); the char portraits stay unpainted (mapping unread).
 *
 * Pure ops (mission-paint idiom). Record: `.analysis/rop6/audit/VPF1-form-art.md`.
 * @module render/rop6/costume-paint
 */

/** [p6-VPF] F3: form-20 chrome sprite blobs (1_19.bin; rects = the cascade
 *  output, verified this round). */
export const ROP6_COSTUME_CHROME = Object.freeze({
  contentBg: 256, // m_sgContentAreaBG (460,0,920,768)
  infoTabNoAct: 344, // m_sgInfoTabBtn_NoAct (463,0,235,87)
  infoTabAct: 392, // m_sgInfoTabBtn_Act (463,0,235,87)
  costumeTabNoAct: 596, // m_sgCostumeTabBtn_NoAct (696,0,235,87)
  costumeTabAct: 644, // m_sgCostumeTabBtn_Act (696,0,235,87)
  infoBg0: 1104, // m_sgInfoFile_BG0 (463,86,822,203)
  infoBg1: 1188, // m_sgInfoFile_BG1 (463,86,822,203)
  infoBoundLine: 1368, // m_sgInfoFile_BoundLine (434,169,800,4)
  infoNewMark: 1484, // m_sgInfoFile_NewMark (484,78,73,52)
  bound0: 1896, // m_sgCostume_BoundLine0 (463,83,1200,128)
  bound1: 1980, // m_sgCostume_BoundLine1 (463,332,1200,128)
  bound2: 2064, // m_sgCostume_BoundLine2 (463,582,1200,128)
  headLeft: 2180, // m_sgCostume_Head_LeftBtn (463,187,63,81)
  headRight: 2264, // m_sgCostume_Head_RightBtn (1217,187,63,81)
  bodyLeft: 5004, // m_sgCostume_Body_LeftBtn (463,439,63,81)
  bodyRight: 5088, // m_sgCostume_Body_RightBtn (1217,439,63,81)
  defaultBtn: 7796, // m_sgCostume_DefaultBtn (458,579,192,81)
  cashBtn: 7996, // m_sgCashShopBtn (1214,582,66,66)
  rateBg: 8588, // m_sgTotalComplateRateBG (309,737,153,32)
  charLeft: 8704, // m_sgCharacterList_LeftBtn (464,638,86,130)
  charRight: 8788, // m_sgCharacterList_RightBtn (1194,638,86,130)
  cancel: 10588, // m_sgCancelBtn (-3,0,135,106)
});

/** [p6-VPF] F3: strip areas, ANCHORED (cascade @2312/@5136). */
export const ROP6_COSTUME_STRIP_AREAS = Object.freeze([
  Object.freeze({ x: 532, y: 144, w: 676, h: 176 }),
  Object.freeze({ x: 532, y: 395, w: 676, h: 176 }),
]);
export const ROP6_COSTUME_STRIP_STRIDE = 162; // shipped row art is 162x162 (mount cite)

const ROP6_INFO_BASE_Y = 86;
const ROP6_INFO_ROW_PITCH = 203; // m_pnlInfoFileBase @1016 (h=203)
const ROP6_INFO_MAX_VISIBLE = 3; // m_pnlInfoBase @976 (h=584)

function pushBlobList(ops, specs) {
  for (const [name, off, x, y] of specs) {
    ops.push({ t: 'blob', name, off, x, y, state: 1, rectProof: 'blob' });
  }
}

function planCostumeInfoTab(screen, ops, refused) {
  const C = ROP6_COSTUME_CHROME;
  let info = null;
  if (typeof screen?.infoList === 'function') {
    try {
      info = screen.infoList();
    } catch {
      refused.push('rop6-costume-info-threw');
    }
  }
  const items = info && Array.isArray(info.items) ? info.items : [];
  const limit = Math.min(items.length, ROP6_INFO_MAX_VISIBLE);
  for (let i = 0; i < limit; i += 1) {
    const item = items[i];
    if (!item) continue;
    const rowY = ROP6_INFO_BASE_Y + i * ROP6_INFO_ROW_PITCH;
    ops.push({ t: 'blob', name: `info${i}Bg`, off: item.unlocked ? C.infoBg0 : C.infoBg1, x: 463, y: rowY, state: 1, rectProof: 'blob' });
    if (!item.unlocked) continue;
    ops.push({ t: 'blob', name: `info${i}Bound`, off: C.infoBoundLine, x: 434, y: rowY + 83, state: 1, rectProof: 'blob' });
    if (item.unread) {
      ops.push({ t: 'blob', name: `info${i}New`, off: C.infoNewMark, x: 484, y: rowY - 8, state: 1, rectProof: 'blob' });
    }
    ops.push({
      t: 'text', area: `info${i}-index`, str: String(i + 1).padStart(2, '0'),
      x: 530, y: rowY + 53, w: 66, mode: 0x12, align: 'center', color: 0xff2f2f34, slot: 1, alpha: 100, rectProof: 'byte',
    });
    if (item.title) {
      ops.push({
        t: 'text', area: `info${i}-title`, str: item.title,
        x: 568, y: rowY + 53, w: 617, mode: 0x11, align: 'left', color: 0xffc9e5e5, slot: 0, alpha: 100, rectProof: 'byte',
      });
    }
    if (item.detail) {
      ops.push({
        t: 'text', area: `info${i}-detail`, str: item.detail,
        x: 518, y: rowY + 131, w: 668, mode: 0x11, align: 'left', color: 0xff779797, slot: 1, alpha: 100, rectProof: 'byte',
      });
    }
  }
}

function planCostumeStrips(screen, ops, refused) {
  for (let part = 0; part <= 1; part += 1) {
    let listing = null;
    try {
      listing = screen.listing(part);
    } catch {
      refused.push(`rop6-costume-listing-threw-${part}`);
      continue;
    }
    const rows = listing && Array.isArray(listing.rows) ? listing.rows : [];
    if (!rows.some((r) => r && r.art && Number.isInteger(r.art.set))) continue;
    const win = listing.window ?? { start: 0, count: rows.length, stride: ROP6_COSTUME_STRIP_STRIDE };
    const area = ROP6_COSTUME_STRIP_AREAS[part];
    const stride = win.stride ?? ROP6_COSTUME_STRIP_STRIDE;
    for (let k = win.start; k < Math.min(win.start + win.count, rows.length); k += 1) {
      const row = rows[k];
      if (!row || !row.art || !Number.isInteger(row.art.set)) continue;
      ops.push({
        t: 'strip', area: `part${part}row${k}`, set: row.art.set, cut: row.art.cut ?? 0,
        x: area.x + (k - win.start) * stride, y: area.y, w: stride, h: stride,
        rectProof: 'byte',
      });
    }
  }
}

/** [p6-VPF] F3: ops plan for CharacterMenu (form 20). Branches on `screen.mode`:
 *  `0` = Info tab active + profile info rows; `1` (default) = Costume tab active
 *  + costume chrome + catalog-fed strip rows. */
export function planRoP6CostumePaint(screen) {
  const refused = [];
  const ops = [];
  const C = ROP6_COSTUME_CHROME;
  const infoMode = screen?.mode === 0;
  pushBlobList(ops, [
    ['contentBg', C.contentBg, 460, 0],
    ['infoTab', infoMode ? C.infoTabAct : C.infoTabNoAct, 463, 0],
    ['costumeTab', infoMode ? C.costumeTabNoAct : C.costumeTabAct, 696, 0],
  ]);
  if (!infoMode) {
    pushBlobList(ops, [
      ['bound0', C.bound0, 463, 83],
      ['bound1', C.bound1, 463, 332],
      ['bound2', C.bound2, 463, 582],
      ['headLeft', C.headLeft, 463, 187],
      ['headRight', C.headRight, 1217, 187],
      ['bodyLeft', C.bodyLeft, 463, 439],
      ['bodyRight', C.bodyRight, 1217, 439],
      ['defaultBtn', C.defaultBtn, 458, 579],
      ['cashBtn', C.cashBtn, 1214, 582],
    ]);
  }
  pushBlobList(ops, [
    ['rateBg', C.rateBg, 309, 737],
    ['charLeft', C.charLeft, 464, 638],
    ['charRight', C.charRight, 1194, 638],
    ['cancel', C.cancel, -3, 0],
  ]);
  if (infoMode) planCostumeInfoTab(screen, ops, refused);
  else planCostumeStrips(screen, ops, refused);
  return { ops, refused };
}

function paintOneCostumeOp(op, target, art, painted, refused) {
  const fail = (why) => {
    painted.skipped += 1;
    refused.push(why);
  };
  if (op.t === 'strip') {
    const im = art && typeof art.strip === 'function' ? art.strip(op.set, op.cut) : null;
    if (!im) { fail(`rop6-costume-strip-missing-${op.set}:${op.cut}`); return; }
    target.strip(op.set, op.cut, op.x, op.y, op.w, op.h);
    painted.strip += 1;
    return;
  }
  if (op.t === 'blob') {
    const b = art && typeof art.blob === 'function' ? art.blob(op.off) : null;
    if (!b) { fail(`rop6-costume-blob-missing-${op.off}`); return; }
    target.blitBlob(op.off, op.x, op.y, { state: op.state });
    painted.blob += 1;
    return;
  }
  if (op.t === 'text') {
    if (!op.str || typeof target?.text !== 'function') {
      fail(`rop6-costume-text-${!op.str ? 'empty' : 'no-target'}-${op.area || '?'}`);
      return;
    }
    target.text(op.str, op.x, op.y, {
      w: op.w, mode: op.mode, align: op.align, color: op.color, slot: op.slot, alpha: op.alpha,
    });
    painted.text += 1;
    return;
  }
  fail(`rop6-costume-unknown-op-${op.t || '?'}`);
}

/** [p6-VPF] F3: execute a costume plan onto `target` (`blitBlob/strip/text`)
 *  with `art` (`blob(off)->{}|null`, `strip(set,cut)->{w,h}|null`).
 *  Returns counts + named refusals. */
export function paintRoP6CostumePlan(plan, target, art) {
  const refused = [...(plan.refused || [])];
  const painted = { blob: 0, strip: 0, text: 0, skipped: 0 };
  for (const op of plan.ops || []) {
    if (!op || typeof op.t !== 'string') {
      painted.skipped += 1;
      refused.push('rop6-costume-unknown-op-null');
      continue;
    }
    try {
      paintOneCostumeOp(op, target, art, painted, refused);
    } catch {
      painted.skipped += 1;
      refused.push(`rop6-costume-paint-threw-${op.area || op.name || op.t || '?'}`);
    }
  }
  return { painted, refused };
}
