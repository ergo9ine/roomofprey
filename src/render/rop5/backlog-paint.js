/** RoP5 form 9 backlog painter: turns `roP5BacklogView` into canvas ops.
 *
 * Draw order = form tree order: BG dim (FillFullAlphaRect @0x13ce84),
 * line/deco/title sprites (set 15), scrollbar (up sprite, track+thumb
 * DrawImgEx @0x13d4b4-3a, down sprite), then the text area (voice blits,
 * names, bodies @0x13d564) and the rule lines @0x13e06a-118. Every panel
 * clips to its anchored rect (`cflUiContainer::Draw` @0x19d0b2-0f6).
 * Missing assets silent-skip through paintRoP5Scene, never throw.
 * @module render/rop5/backlog-paint
 */
import { paintRoP5Scene } from './scene.js';
import { freshRoP5Fx } from './sprite.js';
import { paintRoP5Dialogue } from '../../ui/rop5/dialogue.js';
import { ROP5_BACKLOG_LINE_GAP } from '../../ui/rop5/backlog.js';

const blit = (setNo, imgNo, x, y, fx) => ({
  op: { kind: 'blit', el: { setNo, imgNo, box: { x, y, w: 0, h: 0 }, align: 9, ...(fx ? { fx } : {}) } },
});
const sprite = (s) => ({ op: { kind: 'sprite', x: s.x, y: s.y, sprite: { setNo: s.setNo, dataIdx: s.dataIdx, cutIdx: s.cutIdx ?? 0 } } });

/** Pure paint plan: ordered clip groups of scene ops / text items. */
export function planRoP5Backlog(view) {
  const groups = [];
  groups.push({
    clip: null,
    items: [{ op: { kind: 'rect', el: { color: view.dim.color, alpha: view.dim.alpha / 100, box: { x: view.dim.x, y: view.dim.y, w: view.dim.w, h: view.dim.h } } } }],
  });
  for (const s of view.sprites) groups.push({ clip: s.clip, items: [sprite(s)] });
  if (view.scrollbar) {
    const sb = view.scrollbar;
    groups.push({ clip: sb.up.clip, items: [sprite(sb.up)] });
    groups.push({
      clip: sb.body,
      items: [
        blit(sb.track.setNo, sb.track.imgNo, sb.track.x, sb.track.y, { ...freshRoP5Fx(), flags: 0x100, scaleX: 100, scaleY: sb.track.scaleY }),
        blit(sb.thumb.setNo, sb.thumb.imgNo, sb.thumb.x, sb.thumb.y),
      ],
    });
    groups.push({ clip: sb.down.clip, items: [sprite(sb.down)] });
  }
  if (view.area) {
    const items = [];
    for (const row of view.area.rows) {
      if (row.voice) items.push(blit(row.voice.setNo, row.voice.imgNo, row.voice.x, row.voice.y));
      if (row.name) items.push({ text: row.name });
      if (row.body) items.push({ text: row.body });
    }
    const rule = view.area.rule;
    for (const y of view.area.rules) {
      items.push(blit(rule.setNo, rule.left, rule.xLeft, y));
      items.push(blit(rule.setNo, rule.mid, rule.xMid, y, { ...freshRoP5Fx(), flags: 0x100, scaleX: rule.midScaleX, scaleY: 100 }));
      items.push(blit(rule.setNo, rule.right, rule.xRight, y));
    }
    groups.push({ clip: view.area.clip, items });
  }
  return { groups };
}

/** Paint one backlog view. `font` = the play font {family,size,height}. */
export function paintRoP5Backlog(ctx, view, assets, { font } = {}) {
  const { groups } = planRoP5Backlog(view);
  let painted = 0;
  for (const g of groups) {
    ctx.save();
    try {
      if (g.clip) {
        ctx.beginPath();
        ctx.rect(g.clip.x, g.clip.y, g.clip.w, g.clip.h);
        ctx.clip();
      }
      for (const item of g.items) {
        if (item.op) {
          painted += paintRoP5Scene(ctx, { ops: [item.op], viewW: view.surface.w, viewH: view.surface.h }, assets);
        } else if (item.text) {
          const t = item.text;
          painted += paintRoP5Dialogue(ctx, {
            bytes: t.bytes, layout: t.layout,
            anchor: { x: t.x, y: t.y, align: 9 },
            font: { ...font, lineHeight: ROP5_BACKLOG_LINE_GAP },
            style: t.style,
          });
        }
      }
    } finally {
      ctx.restore();
    }
  }
  return painted;
}
