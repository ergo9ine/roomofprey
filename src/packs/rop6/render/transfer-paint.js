/** Pack-6 (회색도시 2) transfer + failure-overlay paint.
 *
 * Canvas plans for the transfer dialogs (busy/confirm/result) and the two
 * host overlays (HTTP @042634, fatal @0423b8). Device metrics are dp/sp on
 * a native view; the port paints the 1280x768 viewBox with 1dp = 2px (a
 * port convention — device density is unpinned) and sp = px at that scale.
 * Colors, paddings, text sizes and the button ORDER ([copy][back],
 * [copy][quit], [negative][positive]) are dex-verbatim; the dialog chrome
 * (AlertDialog frame) is framework-unpinned and drawn as a plain box.
 *
 * Shapes: plan fns take (state, viewBox, measure) and return { ops, hits }
 * where ops are {t:'rect'|'text', ...} and hits are [{id,x,y,w,h}] in
 * viewBox px. paintRoP6TransferOps executes ops against a tiny ctx
 * ({fillRect, text}); rop6TransferHit resolves a tap point to a hit id.
 */

import { ROP6_TRANSFER_STRINGS } from '../ui/transfer.js';

/** dp -> viewBox px (port convention; device density unpinned). */
export const ROP6_TRANSFER_DP = 2;

/** Device colors (Color.rgb literals in buildHttpFailureView @042634 and
 *  buildFailureView @0423b8 — the two overlays do NOT share colors). */
export const ROP6_TRANSFER_COLORS = Object.freeze({
  overlayBg: '#1f1800', // Color.rgb(31, 24, 0) — HTTP @042634
  reportBg: '#141000', // Color.rgb(20, 16, 0) — HTTP @042634
  fatalBg: '#300000', // Color.rgb(48, 0, 0) — fatal @042408
  fatalReportBg: '#180000', // Color.rgb(24, 0, 0) — fatal @04253e
  title: '#ffffff',
  status: '#cccccc', // CSS hex for Android Color.parseColor("#FFCCCCCC")
  report: '#ffffff',
  dim: 'rgba(0,0,0,0.55)', // port dialog scrim (AlertDialog dims; amount unpinned)
  dialogBg: '#2a2416', // port dialog box (framework chrome unpinned)
  buttonBg: '#4a4230', // port buttons (native Button style unpinned)
  buttonText: '#ffffff',
});

/** Device text sizes in px (sp at the port scale). */
export const ROP6_TRANSFER_SIZES = Object.freeze({
  overlayTitle: 44, // 22sp @042634
  overlayStatus: 28, // 14sp
  overlayReport: 22, // 11sp monospace
  dialogTitle: 36, // port dialog title (AlertDialog title size unpinned)
  dialogText: 26, // port dialog message (unpinned)
  dialogButton: 26, // port dialog buttons (unpinned)
  busyText: 28, // port busy message (unpinned)
});

/** Wrap text to lines with the measure fn (greedy, char-granular). */
export function rop6TransferWrap(str, maxWidth, measure) {
  const out = [];
  for (const para of String(str).split('\n')) {
    if (!para) {
      out.push('');
      continue;
    }
    let line = '';
    for (const ch of para) {
      const next = line + ch;
      if (line && measure(next) > maxWidth) {
        out.push(line);
        line = ch === ' ' ? '' : ch;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

/** Hit-test a point against published hits (first match wins). */
export function rop6TransferHit(hits, x, y) {
  for (const h of hits) {
    if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) return h.id;
  }
  return null;
}

/** Execute ops: ctx = { fillRect(x,y,w,h,fill), text(str,x,y,opts) }. */
export function paintRoP6TransferOps(ops, ctx) {
  for (const op of ops) {
    if (op.t === 'rect') ctx.fillRect(op.x, op.y, op.w, op.h, op.fill);
    else if (op.t === 'text') ctx.text(op.str, op.x, op.y, { size: op.size, color: op.color, bold: !!op.bold, mono: !!op.mono, align: op.align || 'left' });
  }
  return ops.length;
}

const ROP6_DEFAULT_VB = Object.freeze({ x: 0, y: 0, w: 1280, h: 768 });
const stubMeasure = (size) => (s) => s.length * size * 0.6;

function dialogFrame(vb) {
  const w = Math.min(760, vb.w - 80);
  const x = vb.x + Math.round((vb.w - w) / 2);
  return { x, w };
}

function buttonRowOps(ops, hits, buttons, y, h, frame) {
  const gap = 16;
  const bw = Math.min(300, Math.floor((frame.w - 48 - gap) / Math.max(1, buttons.length)));
  const totalW = bw * buttons.length + gap * (buttons.length - 1);
  let x = frame.x + frame.w - 24 - totalW;
  buttons.forEach((b) => {
    ops.push({ t: 'rect', x, y, w: bw, h, fill: ROP6_TRANSFER_COLORS.buttonBg });
    ops.push({
      t: 'text', str: b.label, x: x + Math.round(bw / 2), y: y + Math.round(h / 2),
      size: ROP6_TRANSFER_SIZES.dialogButton, color: ROP6_TRANSFER_COLORS.buttonText, align: 'center',
    });
    hits.push({ id: b.id, x, y, w: bw, h });
    x += bw + gap;
  });
  return h;
}

/** Busy dialog plan (message-only, non-cancelable, no buttons @047fbc). */
export function planRoP6TransferBusy(dialog, vb = ROP6_DEFAULT_VB, measure = null) {
  const ops = [];
  const hits = [];
  const meas = measure || stubMeasure(ROP6_TRANSFER_SIZES.busyText);
  const frame = dialogFrame(vb);
  const lines = rop6TransferWrap(dialog.text, frame.w - 48, meas);
  const h = 48 + lines.length * 36 + 24;
  const y = Math.round(vb.y + (vb.h - h) / 2);
  ops.push({ t: 'rect', x: vb.x, y: vb.y, w: vb.w, h: vb.h, fill: ROP6_TRANSFER_COLORS.dim });
  ops.push({ t: 'rect', x: frame.x, y, w: frame.w, h, fill: ROP6_TRANSFER_COLORS.dialogBg });
  lines.forEach((ln, i) => {
    ops.push({
      t: 'text', str: ln, x: frame.x + 24, y: y + 48 + i * 36,
      size: ROP6_TRANSFER_SIZES.busyText, color: ROP6_TRANSFER_COLORS.title,
    });
  });
  return { ops, hits, fullText: dialog.text };
}

/** Confirm dialog plan (title + message + negative/positive @047890). */
export function planRoP6TransferConfirm(dialog, vb = ROP6_DEFAULT_VB, measure = null) {
  const ops = [];
  const hits = [];
  const meas = measure || stubMeasure(ROP6_TRANSFER_SIZES.dialogText);
  const frame = dialogFrame(vb);
  const lines = rop6TransferWrap(dialog.message, frame.w - 48, meas);
  const textH = lines.length * 32;
  const h = 40 + 44 + textH + 24 + 56 + 28;
  const y = Math.max(vb.y + 24, Math.round(vb.y + (vb.h - h) / 2));
  ops.push({ t: 'rect', x: vb.x, y: vb.y, w: vb.w, h: vb.h, fill: ROP6_TRANSFER_COLORS.dim });
  ops.push({ t: 'rect', x: frame.x, y, w: frame.w, h, fill: ROP6_TRANSFER_COLORS.dialogBg });
  ops.push({
    t: 'text', str: dialog.title, x: frame.x + 24, y: y + 40,
    size: ROP6_TRANSFER_SIZES.dialogTitle, color: ROP6_TRANSFER_COLORS.title, bold: true,
  });
  lines.forEach((ln, i) => {
    ops.push({
      t: 'text', str: ln, x: frame.x + 24, y: y + 40 + 44 + i * 32,
      size: ROP6_TRANSFER_SIZES.dialogText, color: ROP6_TRANSFER_COLORS.title,
    });
  });
  buttonRowOps(ops, hits, [
    { id: 'confirm-negative', label: dialog.negative },
    { id: 'confirm-positive', label: dialog.positive },
  ], y + h - 28 - 56, 56, frame);
  return { ops, hits, fullText: `${dialog.title}\n${dialog.message}` };
}

/** Result dialog plan (single 확인 @048008). */
export function planRoP6TransferResult(dialog, vb = ROP6_DEFAULT_VB, measure = null) {
  const ops = [];
  const hits = [];
  const meas = measure || stubMeasure(ROP6_TRANSFER_SIZES.dialogText);
  const frame = dialogFrame(vb);
  const lines = rop6TransferWrap(dialog.message, frame.w - 48, meas);
  const textH = lines.length * 32;
  const h = 40 + 44 + textH + 24 + 56 + 28;
  const y = Math.max(vb.y + 24, Math.round(vb.y + (vb.h - h) / 2));
  ops.push({ t: 'rect', x: vb.x, y: vb.y, w: vb.w, h: vb.h, fill: ROP6_TRANSFER_COLORS.dim });
  ops.push({ t: 'rect', x: frame.x, y, w: frame.w, h, fill: ROP6_TRANSFER_COLORS.dialogBg });
  ops.push({
    t: 'text', str: dialog.title, x: frame.x + 24, y: y + 40,
    size: ROP6_TRANSFER_SIZES.dialogTitle, color: ROP6_TRANSFER_COLORS.title, bold: true,
  });
  lines.forEach((ln, i) => {
    ops.push({
      t: 'text', str: ln, x: frame.x + 24, y: y + 40 + 44 + i * 32,
      size: ROP6_TRANSFER_SIZES.dialogText, color: ROP6_TRANSFER_COLORS.title,
    });
  });
  buttonRowOps(ops, hits, [{ id: 'result-ok', label: dialog.ok }], y + h - 28 - 56, 56, frame);
  return { ops, hits, fullText: `${dialog.title}\n${dialog.message}` };
}

/** Shared overlay plan (buildHttpFailureView @042634 / buildFailureView
 *  @0423b8): full-screen bg (HTTP #1F1800, fatal #300000 @042408), padding
 *  16/16/16/12 dp, title 22sp bold, status 14sp #FFCCCCCC (top 6dp, bottom
 *  8dp), scroll report 11sp mono (HTTP #141000, fatal #180000 @04253e,
 *  padding 10dp), button row (top 8dp). The report shows the lines
 *  that fit; the rest ride `more` (the device scrolls — no scroll on
 *  canvas, a named approximation). */
function planRoP6FailureOverlay({ title, statusText, reportText, buttons, bg, reportBg }, vb = ROP6_DEFAULT_VB, measure = null) {
  const ops = [];
  const hits = [];
  const DP = ROP6_TRANSFER_DP;
  const C = ROP6_TRANSFER_COLORS;
  const Z = ROP6_TRANSFER_SIZES;
  const meas = measure || stubMeasure(Z.overlayReport);
  const padL = 16 * DP; const padT = 16 * DP; const padR = 16 * DP; const padB = 12 * DP;
  ops.push({ t: 'rect', x: vb.x, y: vb.y, w: vb.w, h: vb.h, fill: bg || C.overlayBg });
  let y = vb.y + padT;
  ops.push({
    t: 'text', str: title, x: vb.x + padL, y, size: Z.overlayTitle, color: C.title, bold: true,
  });
  y += Z.overlayTitle + 8;
  y += 6 * DP;
  const statusLines = rop6TransferWrap(statusText, vb.w - padL - padR, measure || stubMeasure(Z.overlayStatus));
  statusLines.forEach((ln, i) => {
    ops.push({
      t: 'text', str: ln, x: vb.x + padL, y: y + i * (Z.overlayStatus + 6),
      size: Z.overlayStatus, color: C.status,
    });
  });
  y += statusLines.length * (Z.overlayStatus + 6) + 8 * DP;
  const btnH = 56;
  const reportH = Math.max(80, vb.y + vb.h - padB - 8 * DP - btnH - y);
  ops.push({ t: 'rect', x: vb.x + padL, y, w: vb.w - padL - padR, h: reportH, fill: reportBg || C.reportBg });
  const innerW = vb.w - padL - padR - 20 * DP;
  const allLines = rop6TransferWrap(reportText, innerW, meas);
  const lineH = Z.overlayReport + 6;
  const maxLines = Math.max(1, Math.floor((reportH - 20 * DP) / lineH));
  const visible = allLines.slice(0, maxLines);
  visible.forEach((ln, i) => {
    ops.push({
      t: 'text', str: ln, x: vb.x + padL + 10 * DP, y: y + 10 * DP + i * lineH,
      size: Z.overlayReport, color: C.report, mono: true,
    });
  });
  const more = allLines.length - visible.length;
  const by = y + reportH + 8 * DP;
  const gap = 16;
  const bw = Math.min(420, Math.floor((vb.w - padL - padR - gap) / Math.max(1, buttons.length)));
  let x = vb.x + padL;
  buttons.forEach((b) => {
    ops.push({ t: 'rect', x, y: by, w: bw, h: btnH, fill: C.buttonBg });
    ops.push({
      t: 'text', str: b.label, x: x + Math.round(bw / 2), y: by + Math.round(btnH / 2),
      size: Z.dialogButton, color: C.buttonText, align: 'center',
    });
    hits.push({ id: b.id, x, y: by, w: bw, h: btnH });
    x += bw + gap;
  });
  return { ops, hits, fullText: `${title}\n${statusText}\n${reportText}`, more };
}

/** HTTP overlay plan (title 0x3269, buttons [copy][back]). */
export function planRoP6HttpFailure(overlay, vb = ROP6_DEFAULT_VB, measure = null) {
  const S = ROP6_TRANSFER_STRINGS;
  return planRoP6FailureOverlay({
    title: S.H_HTTP_TITLE.text,
    statusText: overlay.status.text,
    reportText: overlay.report,
    buttons: [
      { id: 'http-copy', label: S.H_COPY.text },
      { id: 'http-back', label: S.H_BACK.text },
    ],
  }, vb, measure);
}

/** Fatal overlay plan (title 0x326a, buttons [copy][quit]). */
export function planRoP6Fatal(overlay, vb = ROP6_DEFAULT_VB, measure = null) {
  const S = ROP6_TRANSFER_STRINGS;
  const C = ROP6_TRANSFER_COLORS;
  return planRoP6FailureOverlay({
    title: S.F_FATAL_TITLE.text,
    statusText: overlay.status.text,
    reportText: overlay.report,
    bg: C.fatalBg,
    reportBg: C.fatalReportBg,
    buttons: [
      { id: 'fatal-copy', label: S.H_COPY.text },
      { id: 'fatal-quit', label: S.F_QUIT.text },
    ],
  }, vb, measure);
}
