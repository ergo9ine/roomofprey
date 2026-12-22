/**
 * Pack-6 Mist Theater host: entry/batch gating, .dat persistence, play-event
 * audio, the theater tap lane and the THM keyboard mirror. Pure theater state
 * lives in the imported core modules; this host only wires the DOM/canvas and
 * the hub screen slot supplied by `index.js`.
 */

import { createRoP6FieldView, roP6FieldSceneOps } from '../render/field.js';
import { paintRoP6FieldOps } from '../render/paint.js';
import { ROP6_THEATER_FORM_IDS, rop6StepTheaterPlayTick, rop6TheaterFormBatch } from './state.js';

/** @param {any} h */
function installTheaterState(h) {
  const { canvas, gate, token, getMode, getHubScreen, setHubScreen, getPendingHubScreen, setPendingHubScreen, rop6FetchForm, formWait, infoEnsure, getInfoBytes, patchPolicy, tables, getCash, createTheaterState, serializeTheaterDat, parseTheaterDat, createTheaterServer, buildTheaterBundle, mountTheater, createTheaterPlay, ROP6_THEATER_GATE_OPEN } = h;
  const ROP6_THEATER_LS_KEY = 'rop6.theater.dat.v1';
  h.theater = { server: h.server ?? null, mounted: h.mounted ?? null, wantOpen: false, chainArmed: false, preview: null, downActive: false, scrollKey: '' };
  const st = h.theater;
  const armAutoOpen = (missing, infoPromise) => {
    if (st.chainArmed) return;
    st.chainArmed = true;
    const waits = missing.map((id) => formWait(id - 1));
    if (infoPromise) waits.push(infoPromise);
    Promise.all(waits).then(() => {
      st.chainArmed = false;
      if (!gate.isCurrent(token) || getMode() !== 'mainmenu') return;
      if (st.wantOpen && !getHubScreen()) h.enter();
      h.drainPendingHubOpen();
    }, () => { st.chainArmed = false; });
  };
  const ensure = () => {
    if (st.server && st.mounted) return { server: st.server, tm: st.mounted };
    const batch = rop6TheaterFormBatch((formIndex) => rop6FetchForm(formIndex));
    const hardRefusal = batch.forms.find(({ rec }) => rec && rec.st === 'refused');
    if (hardRefusal) return { refusal: `rop6-theater-blobs-refused:${hardRefusal.id}:${String(hardRefusal.rec.why || '').slice(0, 60)}` };
    const infoPromise = getInfoBytes() ? null : infoEnsure();
    if (batch.missing.length || infoPromise) {
      armAutoOpen(batch.missing, infoPromise);
      return { refusal: 'rop6-theater-blobs-pending', pending: true, missing: batch.missing.length + (infoPromise ? 1 : 0) };
    }
    const thState = createTheaterState({ patchPolicy });
    try {
      const ls = h.robustHost.storage.handle();
      const raw = ls ? ls.getItem(ROP6_THEATER_LS_KEY) : null;
      if (raw) {
        const p = parseTheaterDat(raw);
        if (p.state) Object.assign(thState, p.state);
      }
    } catch { /* expected: fall back to fresh theater state on storage failure */ }
    st.server = createTheaterServer(thState, {
      cash: typeof getCash === 'function' ? getCash() : 0,
      buildBundle: (state, story, meta) => buildTheaterBundle(state, story, meta),
      patchPolicy,
    });
    const blobs = {};
    for (let id = 43; id <= 56; id += 1) blobs[id] = rop6FetchForm(id - 1).bytes;
    st.mounted = mountTheater({
      blobs, infoBytes: getInfoBytes(), server: st.server, play: { createRoP6TheaterPlay: createTheaterPlay },
      tables, gate: ROP6_THEATER_GATE_OPEN, patchPolicy,
    });
    return { server: st.server, tm: st.mounted };
  };
  const persist = () => {
    if (!st.server) return;
    try {
      const ls = h.robustHost.storage.handle();
      if (ls) ls.setItem(ROP6_THEATER_LS_KEY, serializeTheaterDat(st.server.state));
    } catch { /* expected: oversized titles — the safe handle records it */ }
  };
  const enter = () => {
    const e = ensure();
    if (e.refusal) {
      if (e.refusal === 'rop6-theater-blobs-pending') {
        st.wantOpen = true;
        setPendingHubScreen({ screen: 'theater', at: Date.now() });
        canvas.dataset.rop6PendingOpen = 'theater';
      }
      return e;
    }
    st.wantOpen = false;
    setPendingHubScreen(null);
    canvas.dataset.rop6PendingOpen = '';
    e.tm.enter();
    persist();
    setHubScreen({ kind: 'theater', screen: e.tm });
    canvas.dataset.rop6MainmenuHit = 'theater';
    canvas.dataset.rop6MainmenuScreen = `theater:${e.tm.state.screen}`;
    canvas.dataset.rop6Theater = `screen:${e.tm.state.screen}`;
    h.publish();
    return { entered: 'theater', screen: e.tm.state.screen };
  };
  const resume = () => {
    const e = ensure();
    if (e.refusal) return enter();
    st.wantOpen = false;
    setPendingHubScreen?.(null);
    canvas.dataset.rop6PendingOpen = '';
    setHubScreen?.({ kind: 'theater', screen: e.tm });
    canvas.dataset.rop6MainmenuHit = 'theater';
    canvas.dataset.rop6MainmenuScreen = 'theater:' + e.tm.state.screen;
    canvas.dataset.rop6Theater = 'screen:' + e.tm.state.screen + ':resume';
    h.publish?.();
    return { resumed: 'theater', screen: e.tm.state.screen };
  };
  const drainPendingHubOpen = () => {
    if (!getPendingHubScreen() || !h.getPlay() || getMode() !== 'mainmenu' || getHubScreen()) return;
    if (getPendingHubScreen().screen !== 'theater' || !st.wantOpen) return;
    const e = ensure();
    if (!e.refusal) enter();
    else if (!e.pending) {
      setPendingHubScreen(null);
      canvas.dataset.rop6PendingOpen = `refused:${String(e.refusal).slice(0, 60)}`;
    }
  };
  Object.assign(h, { ensure, persist, enter, resume, drainPendingHubOpen });
}

/** @param {any} h @param {any} pend @param {any} field */
function syncTheaterLiveTyping(h, pend, field) {
  const hs = typeof h?.getHubScreen === 'function' ? h.getHubScreen() : null;
  const S = hs?.kind === 'theater' ? hs.screen?.state : null;
  if (!S || !pend || !field) return;
  if (pend.popup === 50 && S.popup?.form === 50) S.popup.value = field.value;
  else if (pend.popup === 51 && S.upload) {
    if (pend.area === 'm_pnlTouch_InputArea_Name') S.upload.st = field.value;
    else if (pend.area === 'm_pnlTouch_InputArea_Notice') S.upload.ss = field.value;
  }
}

/** @param {any} h @param {any} pend @param {any} field */
function releaseTheaterParamText(h, pend, field) {
  if (pend?.kind !== 'param-text') return;
  h.getHubScreen?.()?.screen?.paramText?.('', false);
  if (field) field.maxLength = 524288;
}

/** @param {any} popup */
function popupMaxLength(popup) {
  if (Number.isInteger(popup?.maxLength) && popup.maxLength > 0) return popup.maxLength;
  if (Number.isInteger(popup?.maxLen) && popup.maxLen > 0) return popup.maxLen;
  return 524288;
}

/** @param {any} S @param {any} popup @param {string} area */
function popupInitialValue(S, popup, area) {
  if (popup?.form === 50) return String(popup.value ?? popup.initial ?? '');
  if (popup?.form === 51 && area === 'm_pnlTouch_InputArea_Name') return String(S?.upload?.st ?? '');
  if (popup?.form === 51 && area === 'm_pnlTouch_InputArea_Notice') return String(S?.upload?.ss ?? '');
  return '';
}

/** @param {any} S @param {string} area @param {any} field */
function prefillTheaterPopupInput(S, area, field) {
  if (!field) return;
  const popup = S?.popup ?? null;
  field.maxLength = popupMaxLength(popup);
  field.value = popupInitialValue(S, popup, area);
}

/** @param {any} h @param {any} canvas @param {any} oracleStrings */
function publishTheaterInputs(h, canvas, oracleStrings) {
  const hs = typeof h?.getHubScreen === 'function' ? h.getHubScreen() : null;
  if (!hs || hs.kind !== 'theater' || !hs.screen) {
    canvas.dataset.rop6TheaterHits = '';
    canvas.dataset.rop6TheaterRows = '';
    canvas.dataset.rop6TheaterHitScreen = '';
    return;
  }
  try {
    const S = hs.screen.state;
    const o = oracleStrings(hs.screen);
    canvas.dataset.rop6TheaterHits = o.hits;
    canvas.dataset.rop6TheaterRows = o.rows;
    // Live hit screen differs from the last action recorded in rop6Theater
    canvas.dataset.rop6TheaterHitScreen = S ? `screen:${S.screen}${S.popup ? `+${S.popup.form}` : ''}` : '';
  } catch { /* expected: a publish never breaks the tap */ canvas.dataset.rop6TheaterHitScreen = ''; }
}

/** @param {any} deps @param {any} set @param {any} imgSet @param {any} cut */
function warmCutFrameImages(deps, set, imgSet, cut) {
  const frame = cut ? set.frames?.[cut.frame] : null;
  for (const p of frame?.parts || []) deps.ensureImage(imgSet, p.image);
}

/** @param {any} deps @param {any} op @param {any} tick */
function warmTheaterSpriteOp(deps, op, tick) {
  const set = deps.spriteMap?.get?.(op.set ?? op.setNo) ?? null;
  const data = set?.spriteDatas?.[op.motion];
  const cuts = Array.isArray(data?.cuts) ? data.cuts : [];
  if (!set || !cuts.length) return;
  const tickCut = ((Math.trunc(tick || 0) % cuts.length) + cuts.length) % cuts.length;
  const opCut = Number.isInteger(op.cut) ? Math.min(Math.max(op.cut, 0), cuts.length - 1) : 0;
  const imgSet = set.header?.imageSetNo ?? op.imageSetNo ?? op.set ?? op.setNo;
  for (const cutIdx of [...new Set([tickCut, opCut])]) {
    const cut = cuts[cutIdx] || cuts[0];
    warmCutFrameImages(deps, set, imgSet, cut);
  }
}

/** @param {any} deps @param {any[]} ops @param {any} tick */
function warmTheaterFieldImages(deps, ops, tick) {
  if (!deps || typeof deps.ensureImage !== 'function') return;
  for (const op of ops || []) warmTheaterSpriteOp(deps, op, tick);
}

/** @param {any} h */
function installTheaterAudio(h) {
  const { canvas, soundAction } = h;
  const audio = (ops) => {
    const hubScreen = h.getHubScreen();
    const pl = hubScreen && hubScreen.kind === 'theater' && hubScreen.screen
      ? hubScreen.screen.state?.scriptEditer?.play : null;
    const player = h.getPlay();
    for (const a of ops) {
      if (a.op === 'stop') {
        if (h.theater.preview && h.theater.preview.bus === a.bus && h.theater.preview.slot === a.slot) h.theater.preview = null;
      } else if (a.loop === 1 && pl) {
        h.theater.preview = { bus: a.bus, slot: a.slot, list: pl.list };
      } else if (h.theater.preview && h.theater.preview.bus === a.bus && h.theater.preview.slot === a.slot) {
        h.theater.preview = null;
      }
      try { if (a.op === 'stop') player.audio.stopChannel(a.bus, a.slot); else player.audio.chPlaySound(a.bus, a.slot, a.id, a.loop); } catch { /* expected: hostless preview */ }
    }
  };
  const audioEnded = (bus, slot) => {
    const hs = h.getHubScreen();
    const player = h.getPlay();
    if (!hs || hs.kind !== 'theater' || !hs.screen || typeof hs.screen.previewEnded !== 'function') return;
    const pv = h.theater.preview;
    const pl = hs.screen.state?.scriptEditer?.play;
    if (!pl || !pv || pv.bus !== bus || pv.slot !== slot || pv.list !== pl.list) {
      if (pv && pv.bus === bus && pv.slot === slot) h.theater.preview = null;
      return;
    }
    h.theater.preview = null;
    const r = hs.screen.previewEnded(pv.list);
    if (r && r.audio && player && player.audio) audio(r.audio);
    h.publish();
  };
  const playEvents = (events) => {
    if (!Array.isArray(events) || !events.length) return;
    canvas.dataset.rop6TheaterPlay = events.map((ev) => ev.t).join('+').slice(0, 120);
    const player = h.getPlay();
    for (const ev of events) {
      const snd = soundAction(ev.t, ev.args);
      if (snd && player && player.audio && typeof player.audio.onSound === 'function') {
        try { player.audio.onSound(snd); } catch { /* expected: audio backend may be unavailable in hostless preview */ }
      }
    }
  };
  Object.assign(h, { audio, audioEnded, playEvents });
}

/** @param {any} h */
function installTheaterInput(h) {
  const { canvas, ROP6_DESIGN, oracleStrings } = h;
  let thmInputs = null;
  let thmPending = null;
  let thmSkipShow = false;
  const cssBox = (rect) => {
    const r = canvas.getBoundingClientRect();
    const sx = r.width / ROP6_DESIGN.w;
    const sy = r.height / ROP6_DESIGN.h;
    return {
      left: r.left + rect.x * sx, top: r.top + rect.y * sy,
      width: Math.max(8, rect.w * sx), height: Math.max(8, rect.h * sy),
    };
  };
  const hideInput = () => {
    const pend = thmPending;
    thmPending = null;
    if (pend?.kind === 'param-text') releaseTheaterParamText(h, pend, thmInputs?.field);
    if (thmInputs) thmInputs.field.style.display = 'none';
    canvas.dataset.rop6TheaterInput = 'idle';
  };
  const confirmDom = () => {
    const hs = h.getHubScreen();
    const pend = thmPending;
    if (!hs || hs.kind !== 'theater' || !pend) { hideInput(); return { refusal: 'rop6-thm-no-pending' }; }
    const value = thmInputs ? thmInputs.field.value : '';
    thmPending = null;
    if (thmInputs) thmInputs.field.style.display = 'none';
    canvas.dataset.rop6TheaterInput = 'idle';
    const tm = hs.screen;
    if (pend.kind === 'param-text') {
      const r = tm.paramText?.(value, true);
      h.persist?.(); h.publish?.();
      return r;
    }
    if (pend.popup === 51) {
      const a = tm.touchRect(pend.area);
      if (!a) return { refusal: 'rop6-thm-area-gone' };
      thmSkipShow = true;
      return h.tap(a.x + a.w / 2, a.y + a.h / 2, value);
    }
    const mode = tm.state.popup ? tm.state.popup.mode : '';
    const confirm = mode === 'board-search' ? 'm_pnlTouch_SearchBtn' : 'm_pnlTouch_CreateBtn';
    const c = tm.touchRect(confirm);
    if (!c) return { refusal: 'rop6-thm-confirm-gone' };
    return h.tap(c.x + c.w / 2, c.y + c.h / 2, value);
  };
  const inputsEnsure = () => {
    if (thmInputs) return thmInputs;
    const field = document.createElement('input');
    field.id = 'rop6-thm-field';
    field.type = 'text';
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.style.cssText = 'position:fixed;display:none;pointer-events:auto;background:#ffffff;color:#111111;border:2px solid #3a4356;font:16px sans-serif;padding:2px 6px;box-sizing:border-box;z-index:30;';
    field.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); confirmDom(); } else if (ev.key === 'Escape') { ev.preventDefault(); hideInput(); }
    });
    field.addEventListener('input', () => syncTheaterLiveTyping(h, thmPending, field));
    document.body.appendChild(field);
    thmInputs = { field };
    return thmInputs;
  };
  const placeInput = (el, designRect) => {
    const box = cssBox(designRect);
    el.style.left = `${box.left}px`;
    el.style.top = `${box.top}px`;
    el.style.width = `${box.width}px`;
    el.style.height = `${box.height}px`;
    el.style.display = 'block';
  };
  const publish = () => publishTheaterInputs(h, canvas, oracleStrings);
  const afterTap = (r) => {
    publish();
    const hs = h.getHubScreen();
    if (!hs || hs.kind !== 'theater') { hideInput(); return; }
    const S = hs.screen.state;
    if (thmSkipShow) { thmSkipShow = false; return; }
    if (typeof document === 'undefined') { if (r?.intent === 'theater-param-text') hs.screen.paramText?.('', false); hideInput(); return; }
    if (r && r.intent === 'theater-param-text') {
      const a = hs.screen.touchRect?.(r.hit) ?? { x: 186, y: 455, w: 602, h: 198 };
      const io = inputsEnsure();
      thmPending = { kind: 'param-text', k: r.k, area: r.hit };
      placeInput(io.field, a);
      io.field.maxLength = Number.isInteger(r.maxLen) && r.maxLen > 0 ? r.maxLen : 64;
      io.field.value = String(r.text ?? '');
      try { io.field.focus({ preventScroll: true }); } catch { /* expected: mock field focus may reject options */ io.field.focus(); }
      canvas.dataset.rop6TheaterInput = 'shown:55:' + r.hit;
      return;
    }
    if (r && r.intent === 'theater-popup-input' && /InputArea/.test(String(r.hit ?? '')) && S.popup) {
      const a = hs.screen.touchRect?.(r.hit);
      if (a) {
        const io = inputsEnsure();
        thmPending = { popup: S.popup.form, area: r.hit };
        placeInput(io.field, a);
        prefillTheaterPopupInput(S, r.hit, io.field);
        try { io.field.focus({ preventScroll: true }); } catch { /* expected: mock field focus may reject options */ io.field.focus(); }
        canvas.dataset.rop6TheaterInput = `shown:${S.popup.form}:${r.hit}`;
        return;
      }
    }
    hideInput();
  };
  const cleanupInput = () => {
    if (thmInputs) { try { thmInputs.field.remove(); } catch { /* expected: node may already be detached */ } }
    thmInputs = null;
    thmPending = null;
  };
  Object.assign(h, {
    publish, hideInput, confirmDom, afterTap, cleanupInput,
    hasPendingInput: () => Boolean(thmPending) || Boolean(thmInputs && thmInputs.field.style.display !== 'none'),
  });
}

/** @param {any} h */
function installTheaterTap(h) {
  const { canvas, uiSound, uiSoundLinked, maybeHandleImport, parseBundle, importInto } = h;
  const drainPendingExports = () => {
    const q = h.theater?.server?.state?.pending;
    if (!Array.isArray(q) || !q.length) return;
    while (q.length > 0) {
      const item = q.shift();
      canvas.dataset.rop6TheaterExport = String(item?.name || 'story.theater');
      h.exportBundle?.(item);
    }
    h.persist?.();
  };
  const routeTheaterHostIntent = (r) => {
    if (r?.intent === 'theater-pointshop') h.openHubScreen?.('cashshop', { returnTo: 'theater' });
    else if (r?.intent === 'theater-postbox') h.openHubScreen?.('postbox', { returnTo: 'theater' });
    else if (r?.intent === 'theater-option') h.openHubScreen?.('options', { returnTo: 'theater' });
    else if (r?.intent === 'theater-help') {
      canvas.dataset.rop6TheaterHelp = String(r.key || r.hit || 'help');
      h.showHelp?.(r);
    }
  };
  const tap = (dx, dy, text, fromPointerUp = false) => {
    const hs = h.getHubScreen();
    if (!hs || hs.kind !== 'theater') return { refusal: 'rop6-theater-not-mounted' };
    const preForm = hs.screen.state.popup ? hs.screen.state.popup.form : hs.screen.state.screen;
    const useTouchUp = fromPointerUp && h.theater.downActive && typeof hs.screen.touchUp === 'function';
    h.theater.downActive = false;
    const r = useTouchUp ? hs.screen.touchUp(dx, dy) : hs.screen.tap(dx, dy, text);
    if (r.hit && r.hit !== 'play' && Number.isInteger(preForm) && preForm >= 43) {
      uiSoundLinked((Number.isInteger(r.form) ? r.form : preForm) - 1, r.hit);
    }
    if (r.sound) uiSound(r.sound);
    if (r.audio && h.getPlay() && h.getPlay().audio) h.audio(r.audio);
    h.persist();
    drainPendingExports();
    const S = hs.screen.state;
    canvas.dataset.rop6Theater = `screen:${S.screen}${S.popup ? `+${S.popup.form}` : ''}:${r.intent}`;
    if (S.screen === 0) { h.hubBack(); canvas.dataset.rop6Theater = 'screen:0:exit'; }
    if (r.events) h.playEvents(r.events);
    maybeHandleImport(r, {
      screen: hs.screen, parseBundle, importInto,
      onImported: () => { h.persist(); h.publish(); },
    });
    if (r.refusal) canvas.dataset.rop6TheaterRefused = String(r.refusal).slice(0, 80);
    h.afterTap(r);
    routeTheaterHostIntent(r);
    return r;
  };
  Object.assign(h, { tap });
}

/** @param {any} h @param {any} playFields @param {any} mapId */
function loadTheaterFieldRecord(h, playFields, mapId) {
  playFields.set(mapId, { st: 'loading', view: null });
  let pendingLoad = null;
  try { pendingLoad = h.loadSlmRecord(mapId); } catch { /* expected: a throwing slm loader marks the field failed */ playFields.set(mapId, { st: 'failed', view: null }); return false; }
  Promise.resolve(pendingLoad).then((u8) => {
    try {
      playFields.set(mapId, { st: 'ready', view: createRoP6FieldView(u8, { fieldNo: mapId, viewW: 1280, viewH: 768 }) });
    } catch { /* expected: a malformed slm record paints no field */ playFields.set(mapId, { st: 'failed', view: null }); }
  }, () => { playFields.set(mapId, { st: 'failed', view: null }); });
  return false;
}

/** @param {any} rec @param {any} h @param {any} camera @param {any} tick */
function renderReadyTheaterField(rec, h, camera, tick) {
  rec.view.cam.x = Math.trunc(camera?.x || 0);
  rec.view.cam.y = Math.trunc(camera?.y || 0);
  rec.view.zoom = Number(camera?.zoom) > 0 ? Number(camera.zoom) : 100;
  let deps = null;
  try { deps = h.getFieldArtDeps(); } catch { /* expected: field art deps may be unavailable headless */ return false; }
  if (!deps || typeof deps.paintCtx !== 'function') return false;
  for (const o of rec.view.objects || []) {
    if (o.kind === 'sprite' && Number.isInteger(o.setNo) && typeof deps.ensureSpriteSet === 'function') deps.ensureSpriteSet(o.setNo);
  }
  const ops = roP6FieldSceneOps(rec.view, { sprites: deps.spriteMap });
  if (!ops.length) return false;
  try { warmTheaterFieldImages(deps, ops, tick); } catch { /* expected: warming field images is best-effort */ }
  let res = null;
  try {
    res = paintRoP6FieldOps(deps.paintCtx(), ops, { set: (s) => deps.spriteMap?.get?.(s) ?? null, image: deps.getImage });
  } catch { /* expected: the field painter may lack a live ctx headless */ return false; }
  return Array.isArray(res) && res.some((x) => (x?.drawn | 0) > 0);
}

/** @param {any} h */
function installTheaterPaint(h) {
  const { ctx2d, dsSet, tkRun, uiArtHost, planScreen, paintTheaterArt, hubBack } = h;
  const playFields = new Map();
  const paintTheaterField = (mapId, camera, tick) => {
    if (!Number.isInteger(mapId) || mapId < 0 || typeof h.loadSlmRecord !== 'function' || typeof h.getFieldArtDeps !== 'function') return false;
    if (!playFields.has(mapId)) return loadTheaterFieldRecord(h, playFields, mapId);
    const rec = playFields.get(mapId);
    if (!rec || rec.st !== 'ready' || !rec.view) return false;
    return renderReadyTheaterField(rec, h, camera, tick);
  };
  const paintTheaterPortraits = (chars, tick) =>
    typeof h.paintStagePortraits === 'function' ? Boolean(h.paintStagePortraits(chars, tick)) : false;
  const paint = () => {
    const hs = h.getHubScreen();
    if (!hs || hs.kind !== 'theater' || !ctx2d) return 0;
    const S = hs.screen.state;
    if (S.screen === 'play') {
      try { const warmed = h.rop6FetchForm?.(1); if (warmed?.catch) warmed.catch(() => {}); } catch { /* expected: warming Form 2 is best-effort */ }
    }
    const ops = planScreen(S, hs.screen.mounted);
    const baseHost = uiArtHost?.();
    const artHost = S.screen === 'play' && baseHost ? { ...baseHost, paintTheaterField, paintTheaterPortraits } : baseHost;
    const ink = paintTheaterArt(artHost, { state: S, ops, tick: tkRun() });
    dsSet('rop6TheaterPaint', `${ops.length}/${ink}`);
    return ink;
  };
  const tick = () => {
    const hs = h.getHubScreen();
    if (!hs || hs.kind !== 'theater' || !hs.screen || typeof hs.screen.tick !== 'function') return;
    const t = hs.screen.tick();
    if (t.audio && h.getPlay() && h.getPlay().audio) h.audio(t.audio);
    if (t.events && t.events.some((ev) => ev.intent === 'theater-script-sent')) h.persist();
    rop6StepTheaterPlayTick(hs.screen, h.playEvents);
    const key = `${t.form}:${t.value}:${t.scrolling ? 1 : 0}`;
    if (key !== h.theater.scrollKey) {
      h.theater.scrollKey = key;
      h.publish();
    }
  };
  const back = () => {
    const hs = h.getHubScreen();
    if (!hs || hs.kind !== 'theater') return { refusal: 'rop6-theater-not-mounted' };
    const s = hs.screen.back();
    if (s === 0) hubBack();
    return { screen: s };
  };
  Object.assign(h, { paint, tick, back });
}

/** @param {any} h */
function buildTheaterApi(h) {
  const shellHandle = () => ({
    open: () => h.enter(),
    tap: (dx, dy, text) => h.tap(dx, dy, text),
    paint: () => h.paint(),
    back: () => h.back(),
    draft: (ci, params) => { const r = h.theater.mounted.setDraft(ci, params); h.publish(); return r; },
    upload: (patch) => h.theater.mounted.setUpload(patch),
    importBundle: (text) => h.theater.mounted.importBundle(text, h.parseBundle, h.importInto),
    state: () => (h.getHubScreen() && h.getHubScreen().kind === 'theater'
      ? { screen: h.theater.mounted.state.screen, stories: h.theater.mounted.state.stories.length, scenes: h.theater.mounted.state.scenes.length, popup: h.theater.mounted.state.popup?.form ?? null }
      : { mounted: false }),
    rect: (name) => h.theater.mounted.touchRect(name),
    row: (tpl, list, row) => h.theater.mounted.itemRect(tpl, list, row),
  });
  return {
    ensure: h.ensure,
    enter: h.enter,
    resume: h.resume,
    drainPendingHubOpen: h.drainPendingHubOpen,
    tap: h.tap,
    paint: h.paint,
    tick: h.tick,
    persist: h.persist,
    audio: h.audio,
    audioEnded: h.audioEnded,
    publish: h.publish,
    hideInput: h.hideInput,
    back: h.back,
    shellHandle,
    cleanupInput: h.cleanupInput,
    hasPendingInput: h.hasPendingInput,
    getMounted: () => h.theater.mounted,
    getServer: () => h.theater.server,
    isWanted: () => h.theater.wantOpen,
    markDown: () => { h.theater.downActive = true; },
    clearDown: () => { h.theater.downActive = false; },
    isDown: () => h.theater.downActive,
    FORM_IDS: ROP6_THEATER_FORM_IDS,
  };
}

/**
 * @param {any} deps
 * @returns {any}
 */
export function createRop6TheaterHost(deps) {
  const h = { ...deps };
  installTheaterState(h);
  installTheaterAudio(h);
  installTheaterInput(h);
  installTheaterTap(h);
  installTheaterPaint(h);
  return buildTheaterApi(h);
}
