/** RoP6 (회색도시 2) Mission screen paint: the plan + painter for form 18.
 *
 * Provenance: main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32` — the six area draws
 * (`m_pnlMissionTitleArea__OnDraw @0x16fa3d`, `m_pnlLocationTextArea__OnDraw
 * @0x16f9e5`, `m_pnlCurrentChapterArea__OnDraw @0x16f98d`,
 * `m_pnlHintArea__OnDraw @0x170475`, `OnDraw_SubMissionInfo @0x1704cd`,
 * `__DrawHintData @0x170245`), `EFont::SetNOLFontColor @0x192ac8` /
 * `SetFontAlpha @0x192b4c` / `DrawString @0x1930a0` / `@0x193054`,
 * `GameUtilDraw::DrawImg @0x1a02f4`. Record
 * `.analysis/rop6/audit/CD-mission.md`. Layout constants live in
 * `src/ui/rop6/mission.js` (imported, never duplicated).
 *
 * PROVEN per op (cites in mission.js): strings, colors (title 0xFFC9E5E5,
 * chapter 0xFF435959, location/sub 0xFF779797, hint 0xFF336162 / shown
 * 0xFFA2C2C2, number 0xFF2F2F34), DrawString (x, y, w, align) per area,
 * bullet sets+frames (sub: set 138 frame cleared?0:1; hint: set 94 frame
 * byte5==1?2:1), the hint-row part offsets, rows at anchored x = 126 stepping 117.
 *
 * ROUND 10 — bullet anchors PROVEN (rectProof 'byte'; the old readings are
 *  corrected): the wrapper takes r3 = X, [sp] = Y, r2 = art index,
 *  [sp+4] = ALIGN (the EFont bit encoding — `tst r8,#4/#2/#0x20/#0x10
 *  @0x1a024a-5c` + adjust legs @0x1a02b4-0x1a02c8), [sp+8] = ALPHA (the
 *  +0x1a4 byte — ldrsb r8 @0x170500 / ip @0x1702b4 — via ldrb [sp,#0x90]
 *  @0x1a030a into the uchar first arg of SetTBLIT_FX @0x19fb28),
 *  [sp+0xc] = 0, [sp+0x10] = 0x64 (r1/ip dead in the wrapper). Sub call:
 *  X = 0 (const @0x170512), Y = H/2 (sbfx @0x17051e), align 0x11 =
 *  left-middle (top = Y - imgH/2). Hint call: X = [menu+0x168] = 140,
 *  Y = [menu+0x16c] + row = 25 + row (IndexBG minus HintBox @0x16f86e/
 *  @0x16f880), align 9 = left-top; the IndexNumber (151,35,44,35) centers
 *  EXACTLY on the IndexBG (140,25,66,55), proving both rects.
 *  DrawString align bytes DECODED (rop6MissionAlignDecode): 0x10/0x11 =
 *  left-middle, 0x12 = center-middle, 0x14 = right-middle (bit0 ignored).
 *
 * NOT proven (flagged on the op, never silent):
 *  - [p6-TXT] CLOSED `rop6-mission-font-px`: the NOL font px sizes are the
 *    CreateGraphics tFONT_CREATE_INFO records (theater @0x18f45c: slot 0 =
 *    0x26*k/100 = 38 px @0x18f50a, slot 1 = 28*k/100 = 28 px @0x18f532-36
 *    at the 1280 frame) - text.js ROP6_FONT_SLOTS; the plan keeps passing
 *    `slot` and the host maps it through those slots.
 *  - the sub-text indent (+0x144) VALUE: the rule is max frame width of
 *    set 138 + 8 @0x16f79a-@0x16f814 (w@+4 per the AG cflImageInfo join),
 *    but the +0x28 getter role is shape-inferred, so the host MEASURES it
 *    through the frozen loader and passes it in; missing indent refuses
 *    the sub text ops by name instead of inventing an x.
 *
 * Pure: no DOM, no fetch, no canvas. `art.image(set, frame)` and
 * `art.blob(off)` resolve art (`{w,h}|null`); `target` sinks ops
 * (`fillRect/blit/blitBlob/text`). Missing art refuses the op, never throws.
 */

import {
  ROP6_MISSION_ANCHORED_RECTS,
  ROP6_MISSION_HINT_PARTS,
  ROP6_MISSION_MEMBERS,
  ROP6_MISSION_TEXT,
  missionHintColor,
  missionHintFrame,
  missionSubFrame,
  rop6MissionAlignDecode,
  rop6MissionHintRowRect,
} from '../ui/mission.js';

function memberByName(name) {
  return ROP6_MISSION_MEMBERS.find((m) => m.name === name) || null;
}

/** [P6-UI-20] Runtime bottom-bar rects after `rop6AdjustFormTree` anchors the
 *  three band members on the 1280x768 frame (the authored member rects above
 *  keep their unadjusted y=0/14 seats). The plan uses these for the band blob
 *  and its two captions, so chapter/location sit in the bottom bar and never
 *  collide with the title or the sub rows. */
export const ROP6_MISSION_BOTTOM_RECTS = Object.freeze({
  m_sgBottomInfoAreaBG: Object.freeze({ x: -2, y: 707, w: 1284, h: 61 }),
  m_pnlLocationTextArea: Object.freeze({ x: 636, y: 719, w: 628, h: 35 }),
  m_pnlCurrentChapterArea: Object.freeze({ x: 169, y: 719, w: 464, h: 35 }),
});

/**
 * Build the paint plan for a mounted mission screen. `opts.indent` = the
 * measured sub-text indent (+0x144 rule: maxW(set 138 frames 0,1) + 8).
 * `opts.alpha` = the fade byte +0x1a4 (device animates 0 -> 100 in
 * UpdateMenu @0x1700dd; settled-open = 100).
 */
export function planRoP6MissionPaint(screen, opts) {
  const o = opts || {};
  const refused = [];
  const ops = [];
  const model = screen.model;
  const alpha = Number.isInteger(o.alpha) ? o.alpha : 100;
  const rectOf = (m) => (typeof o.rectOf === 'function' ? o.rectOf(m.off) : null) || ROP6_MISSION_ANCHORED_RECTS[m.name] || ROP6_MISSION_BOTTOM_RECTS[m.name] || m.rect;
  const byName = (name) => rectOf(memberByName(name));

  // Background bands, regOrder paint order (ids 1..3, 5, 26). The
  // m_sgBackGround/m_sgMissionBG bands are steady-blitted by the host
  // before plan execution (ingame-menus VPF lane), so the plan omits them
  // — drawing them here again would double-paint both bands.
  for (const name of ['m_sgMissionInfoAreaBG', 'm_sgMissionTitleBoundLine', 'm_sgBottomInfoAreaBG']) {
    const m = memberByName(name);
    ops.push({ t: 'blob', name, off: m.off, ...rectOf(m), rectProof: 'blob' });
  }
  if (model.empty) return { ops, refused };
  // Title text (menu+0x11c; empty string draws nothing, strlen @0x16fa43).
  if (model.title) {
    const r = byName('m_pnlMissionTitleArea');
    const st = ROP6_MISSION_TEXT.title;
    ops.push({
      t: 'text', area: 'title', str: model.title, x: r.x + st.ax, y: r.y + (r.h >> 1),
      w: r.w, mode: st.align, align: rop6MissionAlignDecode(st.align),
      color: st.color, slot: st.slot, alpha, rectProof: 'byte',
    });
  }
  // Sub rows: bullet (set 138, frame by cleared) + bare title at indent.
  const indent = Number.isInteger(o.indent) ? o.indent : null;
  if (indent === null && model.shownSubs > 0) refused.push('rop6-mission-indent-missing');
  for (let pos = 0; pos < model.shownSubs; pos += 1) {
    const sub = model.subs[pos];
    const r = byName(`m_pnlSubMissionArea${pos}`);
    ops.push({
      t: 'blit', area: `sub${pos}-bullet`, set: 138, frame: missionSubFrame(sub.cleared),
      x: r.x, y: r.y, h: r.h, anchor: 'left-center', alpha, rectProof: 'byte',
    });
    if (sub.text && indent !== null) {
      const st = ROP6_MISSION_TEXT.sub;
      ops.push({
        t: 'text', area: `sub${pos}`, str: sub.text, x: r.x + indent, y: r.y + (r.h >> 1) + st.dy,
        w: r.w, mode: st.align, align: rop6MissionAlignDecode(st.align),
        color: st.color, slot: st.slot, alpha, rectProof: 'byte',
      });
    } else if (sub.text) {
      refused.push(`rop6-mission-subtext-unplaced-${pos}`);
    }
  }
  // Hint rows in the drawable window (anchored x = 126, y0 + k*117).
  const sc = screen.scroll;
  const P = ROP6_MISSION_HINT_PARTS;
  for (let slot = sc.first; slot <= sc.last; slot += 1) {
    const h = model.hints[slot];
    if (!h) continue;
    const rowRect = rop6MissionHintRowRect(slot, sc);
    const y = rowRect.y;
    const rowTag = `hint${slot}`;
    const at = (part) => ({ x: rowRect.x + part.dx, y: y + part.dy, w: part.w, h: part.h });
    // Bound-line + mark clones ([st+0xc]/[st+0x10] — always cloned).
    for (const [part, name, off] of [[P.bound, 'm_sgBaseHintBoundLine', 812], [P.mark, 'm_sgBaseHintMark', 960]]) {
      ops.push({ t: 'blob', area: `${rowTag}-${name}`, name, off, ...at(part), rectProof: 'byte' });
    }
    // Bullet (set 94, frame by byte5) at the IndexBG top-left (X/Y =
    // [menu+0x168]/[menu+0x16c] = 140/25 @0x16f86e/@0x16f880, align 9).
    ops.push({
      t: 'blit', area: `${rowTag}-bullet`, set: 94, frame: missionHintFrame(h.rowByte5),
      ...at(P.indexBg), anchor: 'top-left', alpha, rectProof: 'byte',
    });
    // Number "%.2d" centered on the IndexNumber box, dark on the bullet.
    const num = ROP6_MISSION_TEXT.hintNum;
    ops.push({
      t: 'text', area: `${rowTag}-num`, str: h.number,
      x: rowRect.x + P.indexNum.dx + (P.indexNum.w >> 1), y: y + P.indexNum.dy + (P.indexNum.h >> 1),
      w: P.indexNum.w, mode: num.align, align: rop6MissionAlignDecode(num.align),
      color: num.color, slot: num.slot, alpha, rectProof: 'byte',
    });
    // Hint text: pale iff byte5==1 else teal; y = text-rel + box-H/2.
    ops.push({
      t: 'text', area: `${rowTag}-text`, str: h.text,
      x: rowRect.x + P.text.dx, y: y + P.text.dy + (P.text.h >> 1),
      w: P.text.w, mode: ROP6_MISSION_TEXT.hint.align,
      align: rop6MissionAlignDecode(ROP6_MISSION_TEXT.hint.align),
      color: missionHintColor(h.rowByte5), slot: 1, alpha, rectProof: 'byte',
    });
    // New-mark XOR clear-mark (ldrb/cbnz @0x1703f4-@0x1703f6: new wins).
    if (h.isNew) {
      ops.push({ t: 'blob', area: `${rowTag}-new`, name: 'm_sgBaseHintNewMark', off: 1076, ...at(P.newMark), rectProof: 'byte' });
    } else if (h.clearMark) {
      ops.push({ t: 'blob', area: `${rowTag}-clear`, name: 'm_sgBaseHintClearMark', off: 1160, ...at(P.clearMark), rectProof: 'byte' });
    }
  }
  // Chapter + location (both draw when present; the bottom bar splits at x=636).
  if (model.chapter) {
    const r = byName('m_pnlCurrentChapterArea');
    const st = ROP6_MISSION_TEXT.chapter;
    ops.push({
      t: 'text', area: 'chapter', str: model.chapter, x: r.x + st.ax, y: r.y + (r.h >> 1),
      w: r.w, mode: st.align, align: rop6MissionAlignDecode(st.align),
      color: st.color, slot: st.slot, alpha, rectProof: 'byte',
    });
  }
  if (model.location) {
    const r = byName('m_pnlLocationTextArea');
    const st = ROP6_MISSION_TEXT.location;
    const x = st.ax === 'w' ? r.x + r.w : r.x + st.ax;
    ops.push({
      t: 'text', area: 'location', str: model.location, x, y: r.y + (r.h >> 1),
      w: r.w, mode: st.align, align: rop6MissionAlignDecode(st.align),
      color: st.color, slot: st.slot, alpha, rectProof: 'byte',
    });
  }
  return { ops, refused };
}

/**
 * Execute a plan onto `target` (`fillRect/blit/blitBlob/text`) with `art`
 * (`image(set,frame)->{w,h}|null`, `blob(off)->{w,h}|null`). Returns per-kind
 * paint counts plus named refusals for unresolvable ops. Never throws.
 */
export function paintRoP6MissionPlan(plan, target, art) {
  const refused = [...(plan.refused || [])];
  const painted = { blob: 0, blit: 0, text: 0, skipped: 0 };
  const fail = (op, why) => {
    painted.skipped += 1;
    refused.push(why);
  };
  for (const op of plan.ops || []) {
    if (!op || typeof op.t !== 'string') {
      fail(op, 'rop6-mission-unknown-op-null');
      continue;
    }
    try {
      if (op.t === 'text') {
        if (!op.str) {
          fail(op, `rop6-mission-empty-text-${op.area || '?'}`);
          continue;
        }
        target.text(op.str, op.x, op.y, { w: op.w, mode: op.mode, align: op.align, color: op.color, alpha: op.alpha });
        painted.text += 1;
      } else if (op.t === 'blit') {
        const img = art && typeof art.image === 'function' ? art.image(op.set, op.frame) : null;
        if (!img) {
          fail(op, `rop6-mission-art-missing-${op.set}:${op.frame}`);
          continue;
        }
        // Byte-proven anchors (round 10): sub = left-middle (X = 0 const
        // @0x170512; Y = H/2 @0x17051e, top = Y - imgH/2 via the middle
        // leg @0x1a02b4), hint bullet = left-top (no adjust).
        let x = op.x;
        let y = op.y;
        if (op.anchor === 'left-center') y = op.y + (op.h >> 1) - (img.h >> 1);
        target.blit(op.set, op.frame, x, y, { alpha: op.alpha, w: img.w, h: img.h });
        painted.blit += 1;
      } else if (op.t === 'blob') {
        const b = art && typeof art.blob === 'function' ? art.blob(op.off) : null;
        if (!b) {
          fail(op, `rop6-mission-blob-missing-${op.off}`);
          continue;
        }
        target.blitBlob(op.off, op.x, op.y, { w: op.w, h: op.h, clip: { x: op.x, y: op.y, w: op.w, h: op.h } });
        painted.blob += 1;
      } else {
        fail(op, `rop6-mission-unknown-op-${op.t || '?'}`);
      }
    } catch {
      fail(op, `rop6-mission-paint-threw-${op.area || op.t || '?'}`);
    }
  }
  return { painted, refused };
}
