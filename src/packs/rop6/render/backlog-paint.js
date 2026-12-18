/** RoP6 (회색도시 2) BackLog paint: log content over the form-29 template.
 *
 * The device draws, per visible line, a rule sprite (`__DrawLine @0x15da64`
 * from the SetSprite(0x146,4,1) handle [menu+0xf0] @0x15d714-2a, stepped by
 * [0xdc]=60 @0x15dce8-f0) and each entry's speaker name (name colour, at y +
 * [0xe8]) + wrapped body (body colour -1/white) via `__DrawLogData @0x15dae9`
 * + `EFont::DrawString @0x1930a0`, with the voice-button clones placed at
 * (x, lineY-6). The port's FORM renderer owns the template sprites and the
 * set-326 rule art; THIS module owns the CONTENT: rules, names, bodies,
 * voice buttons, scrollbar thumb.
 *
 * Pure canvas-2d-shaped calls (`setFill`, `fillRect`, `text`, `drawImage`) so
 * tests drive a software raster and count pixels (trap #7: a blank buffer
 * must fail). Rule rows carry setId 326 for the real renderer; here they
 * paint as thin fills (flagged stand-in, never blank).
 * @module render/rop6/backlog-paint
 */
import {
  ROP6_BACKLOG_DIM,
  ROP6_BACKLOG_LINE_STEP,
  ROP6_BACKLOG_RECTS,
  ROP6_BACKLOG_VOICE_W,
} from '../ui/backlog.js';

export const ROP6_BACKLOG_RULE_SET = 0x146; // SetSprite(0x146,4,1) @0x15d714-1e

/**
 * Genuine backlog veil (`FillAlphaRect @0x1a057c`): colour #120600 at alpha
 * 230/255 ≈ 90.2% (oracle-verified) — the plan's dim rides the device
 * values, not the ui layer's generic 80% black.
 */
export const ROP6_BACKLOG_PAINT_DIM = Object.freeze({
  ...ROP6_BACKLOG_DIM,
  alpha: 230 / 255,
  css: 'rgba(18,6,0,0.902)',
});

/** Build the paint plan (no canvas needed). Rules step 60px from the window
 *  y0 while < contents bottom (`__DrawLine` loop @0x15dce8-f0), one per log
 *  line — an empty log draws no rules (the device loop walks entries).
 *  The plan opens with the full-screen modal `dim` op so a host that
 *  replays the plan can never leak the room/HUD behind the log. */
export function planRoP6Backlog(screen) {
  const c = ROP6_BACKLOG_RECTS.contents;
  const w = screen.window();
  const rows = screen.paintRows().filter((r) => {
    const bottom = r.top + r.height * ROP6_BACKLOG_LINE_STEP;
    return bottom > c.y && r.top < c.y + c.h && (r.nameRect || r.bodyRect);
  });
  const rules = [];
  if (rows.length > 0) {
    for (let y = w.y0; y < c.y + c.h; y += ROP6_BACKLOG_LINE_STEP) {
      if (y >= c.y) rules.push({ x: c.x, y, w: c.w, h: 1, set: ROP6_BACKLOG_RULE_SET });
    }
  }
  return { dim: ROP6_BACKLOG_PAINT_DIM, rules, rows, window: w };
}

/** [p6-VPF] F6: the voice-button art (the m_sgVoiceBtn_Sample clone source,
 *  form 29 @580, slot 0 = set 326 data 7 = 72x72 = ROP6_BACKLOG_VOICE_W). */
export const ROP6_BACKLOG_VOICE_ART = Object.freeze({ set: 0x146, data: 6, cut: 0 }); // [p6-VPF] VPF3: m_sgVoiceBtn_Sample @580 slot 1 (the 16-cut loop); cut steps on the backlog tick

/** [P6-UI-09] Paint the full-screen modal veil (#120600 @ 230/255). Canvas-
 *  shaped sinks get the explicit fill before any rule/row under the
 *  viewport clip; op-sink hosts (`index.js`) already own the same veil and
 *  replay `plan.dim`, so the module never double-darkens a host that
 *  exposes no writable `fillStyle`. */
function paintRoP6BacklogDim(ctx, dim) {
  if (!dim || typeof ctx.fillStyle !== 'string') return 0;
  const canClip = typeof ctx.save === 'function' && typeof ctx.beginPath === 'function'
    && typeof ctx.rect === 'function' && typeof ctx.clip === 'function' && typeof ctx.restore === 'function';
  if (canClip) ctx.save();
  try {
    if (canClip) {
      ctx.beginPath();
      ctx.rect(dim.x, dim.y, dim.w, dim.h);
      ctx.clip();
    }
    ctx.fillStyle = dim.css;
    ctx.fillRect(dim.x, dim.y, dim.w, dim.h);
  } finally {
    if (canClip) ctx.restore();
  }
  return 1;
}

/** Paint the plan. Returns {dim, dimPlanned, texts, fills, voices,
 *  voicesArt, voicesFill, rules}. `images.voice(rect)` (optional) probes host
 *  art: truthy skips the fill (the host paints the 326:7 clone in its own
 *  pass); falsy or absent keeps the legacy flagged fill so a blank buffer
 *  still fails. */
export function paintRoP6Backlog(ctx, plan, images = null) {
  const dim = paintRoP6BacklogDim(ctx, plan.dim);
  let texts = 0;
  let fills = 0;
  let voices = 0;
  let voicesArt = 0;
  let voicesFill = 0;
  let rules = 0;
  for (const r of plan.rules) {
    ctx.setFill('rule'); // FLAGGED stand-in for the set-326 sprite (record §refused)
    ctx.fillRect(r.x, r.y, r.w, r.h);
    fills += 1;
    rules += 1;
  }
  for (const r of plan.rows) {
    // [p6-TXT] RC2-06: the device draw words ride a 7th arg (BackLogMenu::
    // __DrawLogData theater @0x1ae960: SetNOLFontColor(slot 0, entry name
    // colour [e+0xc]) @0x1aea0c-12 / (slot 0, body colour [e+8] = -1 white)
    // @0x1aea60-66; DrawString(.., w [0xe4]=1120, align 9 = left/top) @0x1aea40
    // / @0x1aea96) - the host lays the RAW body out through the tag dispatch.
    if (r.nameRect && r.name) {
      ctx.text(r.name, r.nameRect.x, r.nameRect.y, r.nameRect.w, r.nameRect.h, 'speaker', { slot: 0, align: 9, color: r.color });
      texts += 1;
    }
    if (r.bodyRect && r.text) {
      ctx.text(r.text, r.bodyRect.x, r.bodyRect.y, r.bodyRect.w, r.bodyRect.h, 'body', { slot: 0, align: 9, color: 0xffffffff });
      texts += 1;
    }
    const vRect = r.voiceSpriteRect ?? r.voiceRect;
    if (vRect) {
      voices += 1;
      let art = null;
      try {
        art = images && typeof images.voice === 'function' ? images.voice(vRect) : null;
      } catch {
        art = null;
      }
      if (art) {
        if (typeof ctx.drawImage === 'function') ctx.drawImage(art, vRect.x, vRect.y, ROP6_BACKLOG_VOICE_W, ROP6_BACKLOG_VOICE_W);
        voicesArt += 1;
      } else {
        ctx.setFill('voice');
        ctx.fillRect(vRect.x, vRect.y, ROP6_BACKLOG_VOICE_W, ROP6_BACKLOG_VOICE_W);
        fills += 1;
        voicesFill += 1;
      }
    }
  }
  return { dim, dimPlanned: plan.dim ? 1 : 0, texts, fills, voices, voicesArt, voicesFill, rules };
}

/** Scrollbar thumb for the window (the [0xf0] sprite block @0x15dd8a-c8 sizes
 *  by visible/total; geometry here mirrors the mission-list idiom: thumb
 *  spans the body's proportion over the visible fraction, min 20px). */
export function paintRoP6BacklogScrollbar(ctx, screen) {
  const body = ROP6_BACKLOG_RECTS.scrollBody;
  const total = screen.totalLines();
  const visible = ROP6_BACKLOG_RECTS.contents.h / ROP6_BACKLOG_LINE_STEP;
  if (total <= visible) return { thumb: null }; // fits: no thumb travel
  const frac = visible / total;
  const h = Math.max(20, Math.trunc(body.h * frac));
  const travel = body.h - h;
  const y = body.y + Math.trunc((travel * screen.scroll()) / screen.maxScroll());
  ctx.setFill('thumb');
  ctx.fillRect(body.x, y, body.w, h);
  return { thumb: { x: body.x, y, w: body.w, h } };
}
