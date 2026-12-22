/**
 * Pack-6 small goal banner rows.
 *
 * Original SmallGoalManager::Draw @0x176868 (original) paints each live
 * row as one dark plate holding a status icon and its goal text. A
 * completed row re-inks the text grey and shows a red strike over the
 * text. The row fade reaches the text and the icon while the strike
 * stays opaque. This painter executes rows built by tick() in
 * ui/small-goals.js and owns no timing or text measuring.
 *
 * Rects and the icon blit run under the 1280x768 design transform in
 * the manner of withTalkExtraDesign in ui-art-host.js. Text runs at
 * identity because drawText applies the canvas scale itself.
 *
 * @module packs/rop6/render/small-goals
 */

const ROP6_DESIGN_W = 1280;
const ROP6_DESIGN_H = 768;
const ROP6_SMALL_GOAL_BG = '#161616';
const ROP6_SMALL_GOAL_STRIKE = '#da1e1e';
const ROP6_SMALL_GOAL_ICON_SET = 307;
const ROP6_SMALL_GOAL_ICON_SIZE = 27;
const ROP6_SMALL_GOAL_ROW_H = 34;

/**
 * Paint one small goal row.
 * @param {any} host rop6UiArtHost surface
 * @param {any} row flat row from tick()
 * @param {number} sx canvas to design horizontal scale
 * @param {number} sy canvas to design vertical scale
 * @param {number} prevAlpha alpha held at painter entry
 */
function paintSmallGoalRow(host, row, sx, sy, prevAlpha) {
  if (!row || typeof row !== 'object') return;
  const { ctx2d } = host;
  const complete = !!row.complete;
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  ctx2d.globalAlpha = 1;
  ctx2d.fillStyle = ROP6_SMALL_GOAL_BG;
  ctx2d.fillRect(row.left, row.top, row.width, ROP6_SMALL_GOAL_ROW_H);
  if (typeof host.drawText === 'function') {
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    host.drawText({
      text: row.text,
      slot: 1,
      x: row.left + 45,
      y: row.top + 19,
      w: row.width,
      h: 24,
      align: 0x11,
      fill: complete ? 0xff75736d : 0xffffffff,
      alpha: row.alpha,
    });
  }
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  ctx2d.globalAlpha = 1;
  if (row.strike > 0) {
    ctx2d.fillStyle = ROP6_SMALL_GOAL_STRIKE;
    ctx2d.fillRect(row.left + 45, row.top + 17, row.strike, 4);
  }
  if (typeof host.blitSteady === 'function') {
    const pct = Number.isFinite(row.alpha)
      ? Math.max(0, Math.min(100, row.alpha))
      : 100;
    ctx2d.globalAlpha = prevAlpha * (pct / 100);
    try {
      // State 0 picks the single slot. Tick 0 is fresh so cut 0 shows.
      // Set 307 parts sit at dy -13 in both states so origin top + 17
      // paints at top + 4.
      host.blitSteady(
        [{ set: ROP6_SMALL_GOAL_ICON_SET, data: complete ? 0 : 1 }],
        0,
        {
          x: row.left + 9,
          y: row.top + 17,
          w: ROP6_SMALL_GOAL_ICON_SIZE,
          h: ROP6_SMALL_GOAL_ICON_SIZE,
        },
        0,
      );
    } finally {
      ctx2d.globalAlpha = prevAlpha;
    }
  }
}

/**
 * Paint small goal rows from tick() in draw order.
 * Empty rows paint nothing and leave the host untouched.
 * @param {any} host rop6UiArtHost surface
 * @param {Array<object>} rows flat rows for this frame
 */
export function paintRop6SmallGoals(host, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  if (!host || !host.ctx2d || !host.canvas) return;
  const { ctx2d, canvas } = host;
  const sx = Number.isFinite(canvas.width) && canvas.width > 0
    ? canvas.width / ROP6_DESIGN_W
    : 1;
  const sy = Number.isFinite(canvas.height) && canvas.height > 0
    ? canvas.height / ROP6_DESIGN_H
    : 1;
  const prevAlpha = Number.isFinite(ctx2d.globalAlpha)
    ? ctx2d.globalAlpha
    : 1;
  ctx2d.save();
  try {
    for (const row of rows) paintSmallGoalRow(host, row, sx, sy, prevAlpha);
  } finally {
    ctx2d.globalAlpha = prevAlpha;
    ctx2d.restore();
  }
}
