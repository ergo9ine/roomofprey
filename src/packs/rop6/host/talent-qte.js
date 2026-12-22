// @ts-check
/**
 * Pack-6 talent screen + QTE finger host: the Talent form (form 23) paint and
 * release legs, the timing quick-time press judge, and the QX single-finger
 * edge stream. State lives on `hostState.ingame.talent` / `.qte`; the live
 * play/mode/boot/tick refs ride the deps getters so one owner stays in index.
 */

import { BoundedAssetCache, releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { getRoP6Text, getRoP6Cell } from '../core/tables.js';
import { parseRoP6SpriteSet } from '../render/sprite.js';
import { ROP6_TEXT_PALETTE } from '../render/text.js';
import { planRoP6Frame, paintRoP6FramePlanned } from '../render/frame.js';
import { planRoP6TimingWidget, stepRoP6TimingAnim, ROP6_TIMING_ART, ROP6_TIMING_VERDICT_DATA } from '../render/timing-paint.js';
import { planRop6TalentText } from '../render/inplay-art.js';
import { rop6TalentTapGate } from '../ui/talent-screen.js';

/**
 * @param {any} c
 */
function installTalentScreen(c) {
  const { getPlay, getBoot, rop6MgMount, rop6MgRect, rop6ParseTlRuns, patchPolicy } = c;
  const ROP6_TL_FORM = 23; // [p6-TL] cBaseFormTalent (IDE word 23)
  const ROP6_TL_UI_STATES = new Set([0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); // [p6-TL] states with the form's input layer up (15-19 = closing/closed)
  const rop6TlRect = (name) => { // [p6-TL] one named form-23 cell, anchored (authored fallback)
    const mount = rop6MgMount(ROP6_TL_FORM);
    return mount ? rop6MgRect(mount, name) : null;
  };
  const rop6TlName = (ch) => { // [p6-TL] _pnlNameTag__OnDraw @0x1ab141: SET_13 row `char` slot 0 via GetXlsString @0x1ab18e-@0x1ab196
    if (!Number.isInteger(ch) || ch < 0) return null;
    const boot = getBoot();
    try { return getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 13, ch, 0)); } catch { return null; }
  };
  const rop6TlRuns = (s) => rop6ParseTlRuns(s, patchPolicy); // [p6-TL] 0x07<N> colour open / 0x0b close (ROP6-B01)
  const rop6TlPairCells = (v) => { // [p6-TL] Talent::SetSelect @0x1ac31c: pair 0 -> But0 panels, else But1
    if (!v || !v.select) return null;
    const p = v.select.pair ? 1 : 0;
    const yes = rop6TlRect(`_pnlTYesBut${p}`);
    const no = rop6TlRect(`_pnlTNoBut${p}`);
    return yes && no ? { yes, no } : null;
  };
  const rop6TlIn = (x, y, r) => r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  // [P6-C05] the cancel twin opens the pause modal. Talent::ActionCancelBut @0x1ad750: PauseTextAndVoice(1) first
  // (bl @0x1ad756: gClEFont+0x3b = 1 @0x1abbb8, StopVoice = ChStopSound(2,0) @0x1abb8e + [ET+0x24] = -1, both owned
  // by play.talentPauseTextAndVoice), the SET_07 row-98 text (GetXlsString @0x1ad768), CommonPop::ShowPopup_Restart
  // (bl @0x1ad776; mode 2 @0x1e1392; SetPopupValue's tail plays popup_center_show @0x1e0366), then
  // PlayUISoundFx('talent_cancel_btn') (b.w @0x1ad78a; device-silent: absent from SET_03). The popup is never
  // deferred: an un-paused restart popup does not exist on the device. hideCancel stays true although the device
  // shows the X ([0x184] = 0: movs r1,#0 @0x1ad76e -> strb @0x1e0310): popup.js hits it at the wrong place (U1).
  const rop6IngTalentModalText = () => {
    try {
      const boot = getBoot();
      const s07 = boot.tables.sheets.SET_07;
      const off = new DataView(s07.rows.buffer, s07.rows.byteOffset, s07.rows.byteLength).getUint32(98 * s07.stride, true);
      return getRoP6Text(boot.tables, off);
    } catch { return ''; }
  };
  const rop6IngTalentCancelOpen = () => {
    const play = getPlay();
    if (c.hostState.overlays.ingTalentPop || c.hostState.overlays.popup || c.hostState.overlays.popupPending) return 'cancel:swallowed';
    if (!c.rop6PopupMountReady()) return 'cancel:swallowed:blobs-pending'; // no deferred open (form 3 is prefetched every play tick, :40071)
    const pv = play && typeof play.talentPauseTextAndVoice === 'function' ? play.talentPauseTextAndVoice() : { status: 'refused', why: 'no-verb' };
    if (!pv || pv.status !== 'paused') return `cancel:swallowed:${(pv && pv.why) || 'refused'}`;
    let opened = null;
    try { opened = c.rop6PopupOpen({ kind: 'restart', short: 2, text: rop6IngTalentModalText(), title: null, hideCancel: true }); } catch { opened = null; }
    if (!opened || opened.opened !== true) {
      try { play.talentPopClose(); } catch { /* expected: the font latch never strands */ }
      return `cancel:swallowed:${(opened && opened.why) || 'refused'}`;
    }
    c.hostState.overlays.ingTalentPop = c.hostState.overlays.popup;
    for (const k of c.hostState.overlays.focusDown.keys()) c.hostState.overlays.focusDown.set(k, c.hostState.overlays.ingTalentPop);
    c.state.talent.down = null; // SetFocusedForm @0x1e1296 drops the captured element ([cflUi+0x1c] = 0 @0x23e08e)
    let st = -1;
    try { const v = play.talentView(); st = v && v.alive ? v.state : -1; } catch { st = -1; }
    c.hostState.overlays.ingTalentStamp = `open:${c.tkRun}:st${st}`;
    c.rop6DsSet('rop6TalentPop', c.hostState.overlays.ingTalentStamp);
    try {
      const cs = c.titleHosts.audio.playUISound('talent_cancel_btn');
      c.hostState.overlays.ingSounds += 1;
      c.canvas.dataset.rop6TalentSound = `${c.hostState.overlays.ingSounds}:${cs.op}:talent_cancel_btn`;
    } catch { c.canvas.dataset.rop6TalentSound = 'refused'; }
    return 'cancel:paused';
  };
  Object.assign(c, { ROP6_TL_FORM, ROP6_TL_UI_STATES, rop6TlRect, rop6TlName, rop6TlRuns, rop6TlPairCells, rop6TlIn, rop6IngTalentModalText, rop6IngTalentCancelOpen });
}

/**
 * @param {any} c
 */
function installTalentTap(c) {
  const { rop6TlRect, rop6TlIn, rop6TlPairCells, rop6IngTalentCancelOpen, ROP6_TL_UI_STATES, rop6PpTakeTrail, rop6ToDesign, rop6IngTalentPaused, getPlay } = c;

  const rop6TlTapPreamble = (pid) => {
    const play = getPlay();
    const downOwner = pid !== null ? c.hostState.overlays.focusDown.get(pid) : (c.hostState.overlays.focusDown.size === 1 ? [...c.hostState.overlays.focusDown.values()][0] : null);
    if (pid !== null) c.hostState.overlays.focusDown.delete(pid);
    if (rop6IngTalentPaused()) return { leg: 'swallow:modal' }; // [P6-C05] rop6OverlayTap eats these first; belt and braces
    if (downOwner && downOwner !== 'talent') { if (pid === null) c.hostState.overlays.focusDown.clear(); return { leg: null }; } // [P6-C05] no Talent element captured DOWN (@0x23de90)
    const v = play && play.talentView ? play.talentView() : null;
    if (!v || !v.alive) return { leg: null };
    return { v, play };
  };
  const rop6TlTapable = (v, play) => {
    // [P6-UI-15] the canonical gate keeps the non-modal animation states
    // (9..12: talk fade / attack flash / mono fade) tappable while it still
    // blocks closing states, the Form-36 tutorial and the cancel-popup pause.
    let gate6 = null;
    try { gate6 = rop6TalentTapGate(v); } catch { gate6 = null; /* expected: a host slice without the import graph */ }
    if (gate6 ? gate6.blocking : !ROP6_TL_UI_STATES.has(v.state)) return false;
    const w = play.waits();
    if (w.includes('text') || w.includes('choice') || w.includes('printpopup') || w.includes('itempop')) return false; // the print window / popups take their own taps
    return w.includes('talk') || Boolean(v.card) || Boolean(v.select); // nothing of the form is live for the script: never trap the field's taps
  };
  const rop6TlSwipeLeg = (v, x, y) => { // [p6-TL] the talk-stop: _pnlTAll reads the finger's travel from its press point (@0x1acf38-@0x1acfba)
    const play = getPlay();
    const trail = (rop6PpTakeTrail() || []).map(rop6ToDesign);
    const p0 = trail.length ? trail[0] : { x, y };
    let far = { dx: 0, dy: 0, m: 0 };
    for (const p of [...trail, { x, y }]) {
      const dx = p.x - p0.x;
      const dy = p.y - p0.y;
      const m = Math.max(Math.abs(dx), Math.abs(dy));
      if (m > far.m) far = { dx, dy, m };
    }
    if (v.talk.stop.act) return String(c.canvas.dataset.rop6TalentTap || '').indexOf('swipe:stopped') === 0 ? 'swipe:stopped' : 'swallow'; // the move already acted
    if (far.m === 0) return 'swallow';
    const r = play.talentSwipe(far.dx, far.dy);
    return `swipe:${r.status}${r.why ? `:${r.why}` : ''}`;
  };
  const rop6TlSkipLeg = (v, x, y) => {
    // [P6-UI-15] _sgSkipBut / its _pnlTSkip twin: finish the typed line in place.
    const play = getPlay();
    if (v.skip && (rop6TlIn(x, y, rop6TlRect('_pnlTSkip')) || rop6TlIn(x, y, rop6TlRect('_sgSkipBut'))) && typeof play.talentSkip === 'function') {
      return `skip:${play.talentSkip().status}`;
    }
    return null;
  };
  const rop6TlSelectLeg = (v, play, x, y) => {
    if (!v.select || v.select.phase !== 'open') return null;
    const cells = rop6TlPairCells(v);
    if (cells && rop6TlIn(x, y, cells.yes)) return `true:${play.talentPress(0).status}`;
    if (cells && rop6TlIn(x, y, cells.no)) return `lie:${play.talentPress(1).status}`;
    return null;
  };
  const rop6TlTapAt = (x, y) => { // [p6-TL] one release on the live Talent form -> the leg (null = not the form's tap)
    const pid = c.hostState.overlays.upPointerId;
    c.hostState.overlays.upPointerId = null;
    const pre = rop6TlTapPreamble(pid);
    if (pre.leg !== undefined) return pre.leg;
    const { v, play } = pre;
    if (!rop6TlTapable(v, play)) return null;
    const skip = rop6TlSkipLeg(v, x, y);
    if (skip !== null) return skip;
    if (v.cancel && rop6TlIn(x, y, rop6TlRect('_pnlTCancelBut'))) return rop6IngTalentCancelOpen(); // [p6-ING] G6a: the pause modal (was refused by name)
    if (v.state === 8 && v.talk && v.talk.stop) return rop6TlSwipeLeg(v, x, y);
    const sel = rop6TlSelectLeg(v, play, x, y);
    if (sel !== null) return sel;
    return v.select ? `miss:${v.select.phase}` : 'swallow';
  };
  Object.assign(c, { rop6TlTapAt });
}

/**
 * @param {any} c
 */
function installTalentGesture(c) {
  const { getPlay, getMode, canvasPoint, rop6ToDesign, rop6IngTalentPaused } = c;
  // [p6-TL] the talk-stop acts ON THE MOVE like the device (_pnlTAll__OnKeypress
  // runs per touch event and fires the first time the finger is > 99 px from
  // its press point while [+0x276] is armed, @0x1acef4-@0x1acf4a); the
  // release-time check in rop6TlTapAt is the fallback for a single-sample drag.
  const rop6TlOnDown = (ev) => {
    if (!c.gate.isCurrent(c.token)) { c.canvas.removeEventListener('pointerdown', rop6TlOnDown); c.canvas.removeEventListener('pointermove', rop6TlOnMove); return; }
    if (!c.rop6GuestInputAllowed()) { c.state.talent.down = null; return; } // [p6-HL] P6-C14
    const pid = (ev && ev.pointerId) ?? 0;
    const play = getPlay();
    if (getMode() !== 'play' || !play) { c.hostState.overlays.focusDown.delete(pid); c.state.talent.down = null; return; }
    if (rop6IngTalentPaused() || c.hostState.overlays.popup) { c.hostState.overlays.focusDown.set(pid, c.hostState.overlays.popup || 'modal'); c.state.talent.down = null; return; } // [P6-C05] CommonPop owns the focus (SetFocusedForm @0x1e1296): a DOWN hit-tests the focused form only (ProcessInputEvent_Touch @0x23df4c-@0x23df76), so no Talent element is captured
    c.hostState.overlays.focusDown.set(pid, 'talent');
    c.state.talent.down = rop6ToDesign(canvasPoint(ev));
  };
  const rop6TlOnMove = (ev) => {
    if (rop6IngTalentPaused()) return; // [P6-C05] a MOVE reaches only the captured element (@0x23df0e-@0x23df10); SetFocusedForm cleared it (@0x23e08e)
    const play = getPlay();
    if (!c.state.talent.down || !c.gate.isCurrent(c.token) || getMode() !== 'play' || !play || !play.talentView || !c.rop6GuestInputAllowed()) return; // [p6-HL] P6-C14 (last term): the swipe acts on this move
    if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
    const v = play.talentView();
    if (!v || v.state !== 8 || !v.talk || !v.talk.stop || !v.talk.stop.armed || v.talk.stop.act) return;
    const p = rop6ToDesign(canvasPoint(ev));
    const dx = p.x - c.state.talent.down.x;
    const dy = p.y - c.state.talent.down.y;
    if (!(Math.abs(dx) > 99 || Math.abs(dy) > 99)) return;
    const r = play.talentSwipe(dx, dy);
    c.state.talent.down = null; // one act per gesture
    c.canvas.dataset.rop6TalentTap = `swipe:${r.status}${r.why ? `:${r.why}` : ''}`;
  };
  const rop6TlOnCancel = (ev) => {
    if (!c.gate.isCurrent(c.token)) { c.canvas.removeEventListener('pointercancel', rop6TlOnCancel); c.canvas.removeEventListener('lostpointercapture', rop6TlOnCancel); return; }
    c.hostState.overlays.focusDown.delete((ev && ev.pointerId) ?? 0);
    c.state.talent.down = null;
  };
  Object.assign(c, { rop6TlOnDown, rop6TlOnMove, rop6TlOnCancel });
}

/**
 * @param {any} c
 */
function installTalentPublish(c) {
  const { rop6TlRect, rop6TlRuns, rop6TlPairCells, rop6DsSet } = c;
  const rop6TlStopState = (tk) => {
    if (!tk.stop) return null;
    if (tk.stop.act) return 'act';
    return tk.stop.armed ? 'armed' : 'closed';
  };
  const rop6TlSelState = (sel) => (sel ? { pair: sel.pair, ph: sel.phase, digit: sel.digit, ring: sel.ring } : null);
  const rop6TlPublish = (v) => { // [p6-TL] the oracle: live form state + the finger's targets
    if (!v || !v.alive) {
      if (c.canvas.dataset.rop6TalentLive) c.canvas.dataset.rop6TalentLive = '';
      if (c.canvas.dataset.rop6TalentHits) c.canvas.dataset.rop6TalentHits = '';
      if (c.canvas.dataset.rop6TalentCancel) c.canvas.dataset.rop6TalentCancel = ''; // [p6-ING] G6a
      return;
    }
    const tk = v.talk;
    rop6DsSet('rop6TalentLive', JSON.stringify({
      st: v.state, mode: v.mode, stages: v.stages, card: v.card ? `${v.card.kind}:${v.card.phase}` : null,
      box: v.box, talk: tk ? { ch: tk.char, len: tk.text.length, shown: tk.shown, ph: tk.phase, stop: rop6TlStopState(tk), k: tk.stop ? tk.stop.k : null } : null,
      monos: v.monos.length, sel: rop6TlSelState(v.select),
      label: v.label, dark: v.dark, gauge: v.gauge, fp: v.fontPaused ? 1 : 0, // [P6-C05] k / ring / fp: the clocks the pause holds (P6-B015 view fields)
    }));
    const cells = v.select && v.select.phase === 'open' ? rop6TlPairCells(v) : null;
    rop6DsSet('rop6TalentHits', cells
      ? `TRUE:${cells.yes.x},${cells.yes.y},${cells.yes.w},${cells.yes.h};LIE:${cells.no.x},${cells.no.y},${cells.no.w},${cells.no.h}`
      : '');
    // [p6-ING] G6a: the cancel twin rect (a touch case strikes the real twin).
    try {
      const cc = v.cancel ? rop6TlRect('_pnlTCancelBut') : null;
      rop6DsSet('rop6TalentCancel', cc ? `${cc.x},${cc.y},${cc.w},${cc.h}` : '');
    } catch { rop6DsSet('rop6TalentCancel', 'refused'); }
    if (tk) rop6DsSet('rop6TalentLine', rop6TlRuns(tk.text).text.slice(0, 120));
  };
  Object.assign(c, { rop6TlStopState, rop6TlSelState, rop6TlPublish });
}

/**
 * @param {any} c
 */
function installTalentPaintBlocks(c) {
  const { rop6TlRect, rop6TlRuns, rop6TlPairCells, rop6TlName, rop6PpRect, rop6PpText } = c;
  const rop6TlPaintCard = (v, tplanOn, kinds, vpf2) => { // _sgStart / _sgRestart / _sgSuccess + the label text panel
    kinds.push(v.card.kind);
    const head = v.card.kind === 'start' ? 'START' : v.card.kind === 'restart' ? 'RESTART' : 'SUCCESS';
    const hr = rop6TlRect(v.card.kind === 'start' ? '_sgStart' : v.card.kind === 'restart' ? '_sgRestart' : '_sgSuccess');
    const vpf2card = v.card.kind === 'start' ? '_sgStart' : v.card.kind === 'restart' ? '_sgRestart' : '_sgSuccess'; // [p6-VPF2]
    if (!vpf2.skip(vpf2card, 640, hr ? Math.max(300, hr.y + 330) : 330)) rop6PpText(head, 640, hr ? Math.max(300, hr.y + 330) : 330, 46, '#ffd479'); // [p6-VPF2]
    const tr = rop6TlRect(v.card.kind === 'success' ? '_pnlSuccessText' : '_pnlTitleText');
    if (v.label && !tplanOn) rop6PpText(rop6TlRuns(v.label).text, tr ? tr.x + tr.w / 2 : 640, tr ? tr.y + tr.h / 2 : 426, 30, '#f2f4f8');
    if (v.card.kind === 'restart' && !tplanOn) rop6PpText(`${v.stages} / 5`, 640, 480, 26, '#cfe3ff');
  };
  const rop6TlPaintGauge = (v, vpf2, kinds) => { // _sgGaugeFull/Empty0..4 (SetGauge @0x1ab92c)
    kinds.push('gauge');
    for (let i = 0; i < 5; i += 1) {
      const r = rop6TlRect(`_sgGaugeFull${i}`);
      if (!r) continue;
      if (vpf2.skip(`_sgGauge${i < v.gauge ? 'Full' : 'Empty'}${i}`, r.x + r.w / 2, r.y + r.h / 2)) continue; // [p6-VPF2]
      rop6PpRect(r, i < v.gauge ? '#ffd479' : 'rgba(255,255,255,0.14)', true);
      rop6PpRect(r, '#8a93a6', false);
    }
  };
  const rop6TlPaintMono = (v, tplanOn, kinds, vpf2) => {
    const monoAt = ['_pnlMono0', '_pnlMono1', '_pnlMono2', '_pnlMono3'];
    for (const m of v.monos) { // DrawMono @0x1ac775: four corner anchors, alpha by the fade counter
      const a = rop6TlRect(monoAt[m.pos]);
      if (!a) continue;
      kinds.push('mono');
      const run = rop6TlRuns(m.text);
      const padH = run.text.length > 18 ? 108 : 68;
      const box = { x: a.x - 320, y: a.y - (padH >> 1), w: 640, h: padH };
      c.ctx2d.globalAlpha = Math.max(0, Math.min(1, m.alpha / 100));
      rop6PpRect(box, 'rgba(18,24,34,0.88)', true);
      rop6PpRect(box, '#6c7f96', false);
      if (!tplanOn) rop6PpText(run.text, a.x, a.y, 24, run.color !== null ? ROP6_TEXT_PALETTE[run.color] : '#f2f4f8');
      c.ctx2d.globalAlpha = 1;
    }
    void vpf2;
  };
  const rop6TlPaintSelect = (v, kinds, vpf2) => { // the answer pair (sets 146/147 or 245/246) + the countdown (_pnlLimitTime, set 145)
    kinds.push(`select:${v.select.phase}`);
    const cells = rop6TlPairCells(v);
    if (cells) {
      const live = v.select.phase === 'open';
      const vpf2pair = v.select.pair ? 1 : 0; // [p6-VPF2]
      for (const [r, label, ans] of [[cells.yes, 'TRUE', 0], [cells.no, 'LIE', 1]]) {
        const chosen = v.select.answer === ans;
        if (vpf2.skip(ans === 0 ? `_sgYesBut${vpf2pair}` : `_sgNoBut${vpf2pair}`, r.x + r.w / 2, r.y + r.h / 2)) continue; // [p6-VPF2]
        rop6PpRect(r, chosen ? 'rgba(255,212,121,0.55)' : (live ? 'rgba(40,46,60,0.9)' : 'rgba(40,46,60,0.5)'), true);
        rop6PpRect(r, live || chosen ? '#ffd479' : '#8a93a6', false);
        rop6PpText(label, r.x + r.w / 2, r.y + r.h / 2, 40, '#f2f4f8');
      }
    }
    const lt = rop6TlRect('_pnlLimitTime');
    if (lt && v.select.phase === 'open' && v.select.digit >= 1 && v.select.digit <= 9 && !vpf2.skip('ring', lt.x + lt.w / 2, lt.y + lt.h / 2)) { // [p6-VPF2]
      rop6PpRect(lt, 'rgba(0,0,0,0.6)', true);
      rop6PpRect(lt, '#ffd479', false);
      rop6PpText(String(v.select.digit), lt.x + lt.w / 2, lt.y + lt.h / 2, 64, '#ffd479');
    }
  };
  const rop6TlPaintTalk = (v, tplanOn, kinds, vpf2) => { // _sgText box + _pnlNameTag + _pnlText (DrawTalkString @0x1ab5c0)
    kinds.push('talk');
    const tb = rop6TlRect('_pnlText');
    const box = tb ? { x: Math.max(0, tb.x), y: tb.y - 10, w: Math.min(1280, tb.w), h: tb.h + 20 } : { x: 0, y: 627, w: 1280, h: 110 };
    if (!vpf2.skip('_sgText', box.x + box.w / 2, box.y + box.h / 2)) { // [p6-VPF2]
      rop6PpRect(box, 'rgba(12,14,20,0.9)', true);
      rop6PpRect(box, '#8a93a6', false);
    } // [p6-VPF2]
    const name = rop6TlName(v.talk.char);
    const nt = rop6TlRect('_pnlNameTag');
    if (name && nt) { if (!vpf2.skip('_sgNameTag', nt.x + nt.w / 2, nt.y + nt.h / 2)) rop6PpRect(nt, 'rgba(98,127,162,0.95)', true); if (!tplanOn) rop6PpText(name, nt.x + nt.w / 2, nt.y + nt.h / 2, 26, '#ffffff'); } // 0xff627fa2 @0x1ab172 [p6-VPF2]
    const run = rop6TlRuns(v.talk.text);
    const shown = Math.max(0, Math.min(run.text.length, v.talk.shown));
    if (!tplanOn) rop6PpText(run.text.slice(0, shown), 640, box.y + box.h / 2, 28, '#f2f4f8');
  };
  const rop6TlPaintStop = (v, kinds, vpf2) => {
    if (v.talk && v.talk.stop && v.talk.stop.armed && !v.talk.stop.act) { // ShowTalkStopEff(1) @0x1abd68: _sgTalkStopEff + arrow (set 151) — swipe now
      kinds.push('stop-armed');
      const stopArtDrew = vpf2.drew('_sgTalkStopEff'); // [p6-VPF2] V-VPF2 FIX3R: per-frame XOR — legacy orange paints iff the art eff did NOT draw this pass. cover-skip wrongly suppressed it while set 151 was still loading (neither-world 0v0: no eff pixels, no orange).
      for (const nm of ['_sgTalkStopEff', '_sgTalkStopEffArrow']) {
        const r = rop6TlRect(nm);
        if (r && !stopArtDrew) { rop6PpRect(r, 'rgba(255,160,64,0.30)', true); rop6PpRect(r, '#ffa040', false); } // [p6-VPF2]
      }
      const ir = rop6TlRect('_sgTalkStopInfo');
      if (!stopArtDrew) rop6PpText('STOP — swipe', ir ? ir.x + ir.w / 2 : 640, ir ? ir.y + ir.h / 2 : 430, 34, '#ffa040'); // [p6-VPF2]
    }
    if (v.talk && v.talk.stop && v.talk.stop.act) { // SetTalkStopAct @0x1abcc0: _pnlTalkStop + the set-152 act at the view centre (DrawTalkStopAct @0x1aca18)
      kinds.push('stop-act');
      if (!vpf2.drew('talentStopAct')) rop6PpText('STOP!', 640, 384, 96, '#ffa040'); // [P6-UI-15] only when the set-152 art did not draw
    }
  };
  Object.assign(c, { rop6TlPaintCard, rop6TlPaintGauge, rop6TlPaintMono, rop6TlPaintSelect, rop6TlPaintTalk, rop6TlPaintStop });
}

/**
 * @param {any} c
 */
function installTalentPaintMain(c) {
  const { rop6TlRect, rop6TlName, rop6PpRect, rop6PpText, rop6DsSet, rop6TlPaintCard, rop6TlPaintGauge, rop6TlPaintMono, rop6TlPaintSelect, rop6TlPaintTalk, rop6TlPaintStop, rop6Vpf2PaintTalent } = c;
  const rop6TlPaintTextSlots = (tplan) => { // [P6-UI-15] text slots last: ink over the form art and the mono plates
    for (const s of tplan.slots) {
      c.rop6TxtDraw(null, {
        text: s.text, slot: s.slot ?? 0, x: s.x, y: s.y + (s.dy || 0), w: s.w, align: s.align,
        alpha: Number.isFinite(s.alpha) ? Math.round(s.alpha * 100) : 100,
        fill: 0xfff2f4f8,
        ...(s.typing ? { typing: s.typing } : {}),
      }, null);
    }
  };
  const rop6TlPaint = (viewIn) => { // [p6-TL] the Talent form over the scene (stand-in fills, device geometry)
    if (!viewIn || !viewIn.alive) return;
    let v = viewIn;
    const kinds = [];
    // [P6-UI-15] the device text slots (align 0x11 / 0x12) replace the sans
    // rop6PpText stand-ins once the staged face is resident.
    if (v.talk && !v.talk.name) { const n = rop6TlName(v.talk.char); if (n) v = { ...v, talk: { ...v.talk, name: n } }; }
    const tplan = planRop6TalentText(v, rop6TlRect);
    const tplanOn = !!(c.rop6Txt && c.rop6TxtFontReady());
    if (v.card || v.dark) { // the title black back (DrawBackRect @0x1ab730) / the colour back (set 137)
      c.ctx2d.fillStyle = v.card ? 'rgba(0,0,0,0.78)' : 'rgba(0,0,0,0.5)';
      c.ctx2d.fillRect(0, 0, c.canvas.width, c.canvas.height);
    }
    if (v.talk && v.talk.stop && v.talk.stop.act) {
      c.ctx2d.fillStyle = 'rgba(0,0,0,0.35)';
      c.ctx2d.fillRect(0, 0, c.canvas.width, c.canvas.height);
    }
    const vpf2 = rop6Vpf2PaintTalent(v); // [p6-VPF2] device art over the dim, under the overlay; stand-ins below keep what art misses
    if (v.card) rop6TlPaintCard(v, tplanOn, kinds, vpf2);
    if (v.gauge !== null && v.gauge !== undefined) rop6TlPaintGauge(v, vpf2, kinds);
    if (v.cancel) { const cc = rop6TlRect('_pnlTCancelBut'); if (cc && !vpf2.skip('_sgCancelBut', cc.x + cc.w / 2, cc.y + cc.h / 2)) { rop6PpRect(cc, '#8a93a6', false); rop6PpText('X', cc.x + cc.w / 2, cc.y + cc.h / 2, 28, '#8a93a6'); } } // [p6-VPF2]
    rop6TlPaintMono(v, tplanOn, kinds, vpf2);
    if (v.select) rop6TlPaintSelect(v, kinds, vpf2);
    if (v.talk && v.box !== 'hidden') rop6TlPaintTalk(v, tplanOn, kinds, vpf2);
    rop6TlPaintStop(v, kinds, vpf2);
    if (v.attack) { c.ctx2d.fillStyle = 'rgba(200,0,0,0.25)'; c.ctx2d.fillRect(0, 0, c.canvas.width, c.canvas.height); kinds.push('attack'); } // _pnlAttackRed @0x1ac54c
    if (tplanOn) rop6TlPaintTextSlots(tplan);
    rop6DsSet('rop6TalentPaint', `painted:${kinds.join('+') || 'form'}`);
  };
  Object.assign(c, { rop6TlPaint });
}

/**
 * @param {any} c
 */
function installQteState(c) {
  const { getPlay } = c;
  const rop6QtKinds = new Set(['tab', 'tabRush']);
  const rop6QtLiveKind = () => {
    try { const v = getPlay() && getPlay().verdictState ? getPlay().verdictState() : null; return v && v.qte ? v.qte.kind : null; } catch { return null; }
  };
  // [p6-INT3] DP x QT: canvasPoint is CSS px and DP's backing is css x min(dpr, 2), so the
  // design map divides by the CSS size the host maps by (rop6DpCss, as rop6ToDesign does) -
  // canvas.width put every phone ring touch at HALF its design position.
  const rop6QtDesign = (pt) => ({
    x: ((pt.x + 0.5) * c.ROP6_DESIGN.w) / Math.max(1, c.rop6DpCss.w || c.canvas.width),
    y: ((pt.y + 0.5) * c.ROP6_DESIGN.h) / Math.max(1, c.rop6DpCss.h || c.canvas.height),
  });
  Object.assign(c, { rop6QtKinds, rop6QtLiveKind, rop6QtDesign });
}

/** @param {HTMLCanvasElement} canvas @param {number} id */
function captureQtePointer(canvas, id) {
  if (!Number.isInteger(id)) return;
  try { canvas.setPointerCapture(id); } catch { /* synthetic or inactive pointer */ }
}

/** @param {any} c */
function installQteTiming(c) {
  const { canvasPoint, rop6QtDesign, refusalOf, getPlay, getMode } = c;
  const rop6TqDown = (ev) => {
    if (!c.gate.isCurrent(c.token)) {
      c.canvas.removeEventListener('pointerdown', rop6TqDown);
      c.canvas.removeEventListener('pointercancel', rop6TqCancel);
      c.canvas.removeEventListener('lostpointercapture', rop6TqCancel);
      return;
    }
    if (!c.rop6GuestInputAllowed()) return; // [p6-HL] P6-C14: a fatal press never judges the QTE beneath (HL-05)
    const play = getPlay();
    if (getMode() !== 'play' || !play) return;
    let q = null;
    try { q = play.verdictState().qte; } catch { q = null; }
    if (!q || q.kind !== 'timing' || q.verdict !== 0) return;
    // cflInputSingleTouchParser @T 0x27b766..0x27b786 ignores other
    // pointers and repeated downs until the tracked finger is lifted.
    if (c.state.qte.claim != null || c.state.qte.finger != null) return;
    const p = canvasPoint(ev);
    const st = q.state || {};
    const seen = `tk${play.frame}:ph${st.phase}:pos${st.pos}:inw${st.inWindow ? 1 : 0}:frm${st.frames}`;
    let t = null;
    const pq = rop6QtDesign(p); // [p6-QX] the finger rides in DESIGN units for every kind (the press is position-free for timing, but it is also the pressed point the next quick-time may read)
    c.state.qte.point = pq;
    try { t = play.qteTouch('press', pq.x, pq.y); } catch (err) { t = { status: `refused:${refusalOf(err)}` }; }
    c.state.qte.claim = ev.pointerId ?? 0;
    // Timing consumes the down here, before the shared gesture handler.
    // Capture this pointer so lifting outside the canvas still ends the claim.
    captureQtePointer(c.canvas, ev.pointerId);
    c.state.qte.presses += 1;
    c.canvas.dataset.rop6TqPress = `${c.state.qte.presses}:${seen}:${JSON.stringify(t ? (t.verdicts ?? t.status) : null)}`.slice(0, 200);
  };
  const rop6TqCancel = (ev) => {
    if (c.state.qte.claim === null || (ev && (ev.pointerId ?? 0) !== c.state.qte.claim)) return;
    const qte = c.state.qte;
    const id = qte.claim;
    qte.claim = null;
    // The general handler only releases pointers it tracks. Timing normally
    // bypasses it, so cancel and lost capture must lift the stored press here.
    if (qte.finger === id || !qte.point) return;
    const point = qte.point;
    if (qte.finger === null) qte.point = null;
    try { getPlay()?.qteTouch('release', point.x, point.y); } catch { /* the session may have ended */ }
  };
  Object.assign(c, { rop6TqDown, rop6TqCancel });
}

/**
 * @param {any} c
 */
function installQteFinger(c) {
  const { canvasPoint, rop6QtDesign, rop6QtLiveKind, refusalOf, getPlay, getMode } = c;
  const rop6QxOwnsDown = () => { const k = c.rop6QtLiveKind(); return k === null || k === 'rush' || k === 'release' || k === 'slide'; };
  const rop6QxFeed = (phase, ev) => {
    const dq = phase === 'release' && (ev.type === 'pointercancel' || ev.type === 'lostpointercapture') ? c.state.qte.point : rop6QtDesign(canvasPoint(ev));
    if (!dq) return;
    c.state.qte.point = phase === 'release' ? null : dq;
    let t = null;
    try { t = getPlay().qteTouch(phase, dq.x, dq.y); } catch (err) { t = { status: `refused:${refusalOf(err)}` }; }
    c.state.qte.edges += 1;
    c.canvas.dataset.rop6QxTouch = `${c.state.qte.edges}:${phase}:${Math.round(dq.x)},${Math.round(dq.y)}:tk${getPlay().frame}:${t ? t.status : 'null'}`;
  };
  const rop6QxOff = () => {
    c.canvas.removeEventListener('pointerdown', rop6QxDown);
    c.canvas.removeEventListener('pointermove', rop6QxMove);
    c.canvas.removeEventListener('pointerup', rop6QxUp);
    c.canvas.removeEventListener('pointercancel', rop6QxUp);
    c.canvas.removeEventListener('lostpointercapture', rop6QxUp);
  };
  const rop6QxDown = (ev) => {
    if (!c.gate.isCurrent(c.token)) { rop6QxOff(); return; }
    if (!c.rop6GuestInputAllowed()) return; // [p6-HL] P6-C14
    const play = getPlay();
    if (getMode() !== 'play' || !play) return;
    if (c.state.qte.claim != null) return;
    if (!rop6QxOwnsDown() && rop6QtLiveKind() === 'timing') return;
    // a second finger while one is tracked: ignored (@0x27b76a-@0x27b772). A new PRIMARY pointer means the tracked one is
    // gone (its lift never reached the canvas): it is lifted first, so no pressed point outlives the real finger.
    if (c.state.qte.finger !== null) {
      if (!ev.isPrimary || rop6QtLiveKind() !== null) return;
      rop6QxFeed('release', ev);
    }
    c.state.qte.finger = ev.pointerId ?? 0;
    c.state.qte.point = rop6QtDesign(canvasPoint(ev));
    captureQtePointer(c.canvas, ev.pointerId);
    if (rop6QxOwnsDown()) rop6QxFeed('press', ev);
  };
  const rop6QxMove = (ev) => {
    if (!c.gate.isCurrent(c.token) || c.state.qte.finger === null || (ev.pointerId ?? 0) !== c.state.qte.finger) return;
    if (ev.pointerType === 'mouse' && (ev.buttons & 1) === 0) return; // a hover is no touch
    if (getMode() !== 'play' || !getPlay()) return;
    rop6QxFeed('moved', ev);
  };
  const rop6QxUp = (ev) => {
    if (!c.gate.isCurrent(c.token) || c.state.qte.finger === null || (ev.pointerId ?? 0) !== c.state.qte.finger) return;
    c.state.qte.finger = null;
    if (!getPlay()) return; // the lift clears the pressed point even if the mode changed while the finger was down
    rop6QxFeed('release', ev);
  };
  Object.assign(c, { rop6QxOwnsDown, rop6QxFeed, rop6QxOff, rop6QxDown, rop6QxMove, rop6QxUp });
}

/**
 * @param {any} c
 */
function installQteArt(c) {
  const rop6TqArt = {
    set: null,
    loading: false,
    images: new BoundedAssetCache({
      maxBytes: Math.floor(c.memBudget * 0.04),
      sizeOf: (v) => (v?.rgba?.byteLength ? v.rgba.byteLength * 2 : 64),
      onEvict: (_k, v) => releaseDrawable(v),
    }),
    marker: null,
    banner: null,
    draws: 0,
  };
  const rop6TqImage = (iset, img) => {
    const k = `${iset}:${img}`;
    const boot = c.getBoot();
    if (!rop6TqArt.images.has(k) && boot && boot.assets && typeof boot.assets.loadImage === 'function') {
      rop6TqArt.images.set(k, null);
      boot.assets.loadImage(iset, img).then((im) => rop6TqArt.images.set(k, im)).catch(() => { rop6TqArt.images.delete(k); });
    }
    return rop6TqArt.images.get(k) ?? null;
  };
  Object.assign(c, { rop6TqArt, rop6TqImage });
}

/**
 * @param {any} c
 */
function installQtePaint(c) {
  const { rop6TqArt, rop6TqImage, rop6DsSet, rop6PpCss, rop6PaintCtxOf, fetchBytes6, getPlay, getTkRun } = c;
  const rop6TqTimingPaint = () => {
    const play = getPlay();
    c.canvas.dataset.rop6TqTick = String(play.frame); // the loop tick, published in every play status (a park rewrites rop6Play)
    let q = null;
    try { q = play.verdictState().qte; } catch { q = null; }
    if (!q || q.kind !== 'timing' || !q.state) { // [P6-UI-27] verdicts (18/21/25/26) paint while the state is present
      rop6TqArt.draws = 0; rop6TqArt.marker = null; rop6TqArt.banner = null;
      rop6DsSet('rop6TqTiming', '');
      return;
    }
    if (!rop6TqArt.set && !rop6TqArt.loading) {
      rop6TqArt.loading = true;
      fetchBytes6(`blobs/sprite.png/1_${ROP6_TIMING_ART.set}.bin`).then((b) => {
        rop6TqArt.set = parseRoP6SpriteSet(b instanceof Uint8Array ? b : new Uint8Array(b), ROP6_TIMING_ART.set);
      }).catch(() => { rop6TqArt.loading = false; });
    }
    rop6TqArt.draws += 1;
    const parsed = rop6TqArt.set;
    if (parsed) {
      rop6TqArt.marker = stepRoP6TimingAnim(parsed, ROP6_TIMING_ART.marker, rop6TqArt.marker);
      rop6TqArt.banner = stepRoP6TimingAnim(parsed, ROP6_TIMING_ART.banner.loop, rop6TqArt.banner);
    }
    // [P6-UI-27] per-role loop cut counts from the staged set: the widget's
    // loops step instead of freezing on cut 0 (banner 12, marker 4, result
    // 18/21 = 1); a pending/absent parse stays 1 (a bare plan is still valid).
    const plan = planRoP6TimingWidget(q.state, {
      draws: rop6TqArt.draws,
      tick: getTkRun(),
      cutCounts: rop6TqCutCounts(parsed, q),
      markerCut: rop6TqArt.marker ? rop6TqArt.marker.cutIdx : 0,
      bannerCut: rop6TqArt.banner ? rop6TqArt.banner.cutIdx : 0,
    });
    if (!plan) { rop6DsSet('rop6TqTiming', 'unresolved'); return; }
    const iset = parsed ? parsed.header.imageSetNo : null;
    const { art, stand } = rop6TqTimingDraw(plan, parsed, iset);
    rop6DsSet('rop6TqTiming', `x0:${plan.layout.x0}:bar:${plan.layout.barY}:win:${plan.window.x},${plan.window.w}:mk:${plan.marker.x}:dir:${plan.marker.dir}:step:${plan.marker.step}:inw:${q.state.inWindow ? 1 : 0}:art:${art}:stand:${stand}:draws:${rop6TqArt.draws}:frm:${q.state.frames}`);
  };
  const rop6TqCutCount = (parsed, idx) => (parsed?.spriteDatas[idx]?.cuts?.length) || 1;
  const rop6TqResultIndex = (q) => ((q.verdict === 2 || q.state?.phase === 3) ? ROP6_TIMING_VERDICT_DATA.lose.result : ROP6_TIMING_VERDICT_DATA.win.result);
  const rop6TqCutCounts = (parsed, q) => ({
    bar: rop6TqCutCount(parsed, ROP6_TIMING_ART.bar.loop),
    track: rop6TqCutCount(parsed, ROP6_TIMING_ART.track.loop),
    prompt: rop6TqCutCount(parsed, ROP6_TIMING_ART.promptOut.loop),
    marker: rop6TqCutCount(parsed, ROP6_TIMING_ART.marker),
    result: rop6TqCutCount(parsed, rop6TqResultIndex(q)),
    banner: rop6TqCutCount(parsed, ROP6_TIMING_ART.banner.loop),
  });
  const rop6TqTimingDraw = (plan, parsed, iset) => {
    const dims = (set, img) => {
      const im = rop6TqImage(iset, img);
      return im ? { w: im.w ?? im.width ?? 0, h: im.h ?? im.height ?? 0 } : null;
    };
    let art = 0;
    let stand = 0;
    const sets = parsed ? new Map([[ROP6_TIMING_ART.set, parsed]]) : null;
    c.ctx2d.save();
    c.ctx2d.setTransform(c.canvas.width / 1280, 0, 0, c.canvas.height / 768, 0, 0);
    for (const o of plan.ops) {
      if (o.op === 'fill') {
        c.ctx2d.globalAlpha = o.alpha / 100;
        c.ctx2d.fillStyle = rop6PpCss(o.argb);
        c.ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
        c.ctx2d.globalAlpha = 1;
        continue;
      }
      let drawn = 0;
      if (parsed) {
        const fp = planRoP6Frame({ slots: [{ set: o.set, data: o.data }], state: 0, cutIdx: o.cut, sets, dims, x: o.x, y: o.y });
        if (fp) {
          for (const part of fp.frame.parts) rop6TqImage(iset, part.image);
          drawn = paintRoP6FramePlanned(rop6PaintCtxOf(c.ctx2d), fp, { image: (set, img) => rop6TqImage(iset, img) });
        }
      }
      if (drawn) art += 1;
      else if (o.role === 'bar') { c.ctx2d.fillStyle = '#2b2f36'; c.ctx2d.fillRect(plan.layout.x0, o.y - 10, plan.layout.bound, 20); stand += 1; }
      else if (o.role === 'marker') { c.ctx2d.fillStyle = '#ffffff'; c.ctx2d.fillRect(o.x - 4, o.y - 24, 8, 48); stand += 1; }
    }
    c.ctx2d.restore();
    return { art, stand };
  };
  Object.assign(c, { rop6TqCutCount, rop6TqResultIndex, rop6TqCutCounts, rop6TqTimingDraw, rop6TqTimingPaint });
}

/**
 * @param {any} deps
 */
export function createRop6TalentQteHost(deps) {
  const c = deps;
  c.state = deps.hostState.ingame;
  installTalentScreen(c);
  installTalentTap(c);
  installTalentGesture(c);
  installTalentPublish(c);
  installTalentPaintBlocks(c);
  installTalentPaintMain(c);
  installQteState(c);
  installQteTiming(c);
  installQteFinger(c);
  installQteArt(c);
  installQtePaint(c);
  return c;
}
