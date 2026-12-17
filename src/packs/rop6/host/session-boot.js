/**
 * Pack-6 session boot helpers: resume-envelope reads, the shell/loading surface,
 * the PH2 state publish, the boot call and the title-hosts boot. These are the
 * browser/boot concerns of `startRoP6`, kept out of the entrypoint so the
 * orchestrator stays small.
 */

import { createRoP6Boot, createRoP6TitleHosts, ROP6_TITLE_FORM_ID } from './boot.js';
import { ROP6_MILESTONE_ENTRY_BLOCK } from './state.js';
import { readRoP6Save } from '../core/save.js';
import { paintRoP6Refusal, ROP6_RB_AUDIO_LOG_CAP } from '../core/session-resilience.js';
import { rop6Ph2EnsureStorage, rop6Ph2MountStorageNotice } from '../core/storage-fallback.js';

/**
 * @param {any} error
 * @returns {string}
 */
export function rop6RefusalOf(error) {
  return String(error?.message ?? error).slice(0, 320);
}

/**
 * Screen-reader/`#status` label for a landed mode (P6-STATUS). Boot writes
 * loading lines through the same `notify` mirror; without a landing update
 * the last loading sentence (`회색도시 2 대본을 읽는 중…`) stays announced
 * forever. Unknown modes clear the mirror instead of inventing a label.
 * @param {string} mode
 * @returns {string}
 */
export function rop6LandingStatusText(mode) {
  switch (mode) {
    case 'title': return '타이틀';
    case 'mainmenu': return '메인메뉴';
    case 'screenrate': return '화면 비율 선택';
    case 'episode': return '에피소드 선택';
    case 'play': return '게임 플레이';
    default: return '';
  }
}

/**
 * Publish the landing status for `mode` through the host `notify` mirror.
 * @param {any} notify
 * @param {string} mode
 * @returns {boolean}
 */
export function publishRop6LandingStatus(notify, mode) {
  if (typeof notify !== 'function') return false;
  notify(rop6LandingStatusText(mode));
  return true;
}

/**
 * @param {any} boot
 * @param {any} gs
 * @param {any} vm
 * @returns {void}
 */
function applyRop6ResumeSave(boot, gs, vm) {
  boot.gs = gs;
  if (!vm || !vm.length) return;
  const pos = JSON.parse(new TextDecoder().decode(vm));
  if (Number.isInteger(pos.block) && pos.block >= 1000) { boot.block = pos.block; boot.fromSave = true; }
  boot.timer = pos && pos.timer ? pos.timer : null;
  if (pos && typeof pos === 'object') boot.cover = { cover: pos.cover, coverSnap: pos.coverSnap };
}

/**
 * @param {any} boot
 * @param {any} robustHost
 * @returns {void}
 */
function readRop6ResumeStore(boot, robustHost) {
  try {
    const store = robustHost.storage.handle();
    if (store) {
      const { gs: rgs, vm } = readRoP6Save(store);
      if (rgs) applyRop6ResumeSave(boot, rgs, vm);
    }
    const forced = Number(new URLSearchParams(location.search).get('block'));
    if (Number.isInteger(forced) && forced >= 1000) { boot.block = forced; boot.fromSave = false; }
  } catch { /* expected: resume is best-effort — never fail the boot over a save */ }
}

/**
 * @param {any} robustHost
 * @returns {any}
 */
export function readRop6ResumeBoot(robustHost) {
  const boot = { gs: null, block: ROP6_MILESTONE_ENTRY_BLOCK, fromSave: false, timer: null, cover: null, rsTail: null, rsForced: false };
  readRop6ResumeStore(boot, robustHost);
  boot.rsForced = (() => { try { const f = Number(new URLSearchParams(location.search).get('block')); return Number.isInteger(f) && f >= 1000; } catch { return false; } })();
  try {
    const rs6Store = robustHost.storage.handle();
    if (rs6Store) boot.rsTail = readRoP6Save(rs6Store).map ?? null;
  } catch { /* expected: the saved map leg is best-effort */ }
  return boot;
}

/**
 * @param {any} canvas
 * @param {any} boot
 * @returns {void}
 */
export function publishRop6ResumeDatasets(canvas, boot) {
  canvas.dataset.rop6Resume = `${boot.block}:${boot.fromSave ? 'saved' : 'fresh'}`;
  canvas.dataset.rop6ResumeMap = boot.rsTail ? `${boot.rsTail.id}:${boot.rsTail.sub}` : (boot.gs ? 'legacy:no-map-tail' : '');
  if (boot.gs) canvas.dataset.rop6ResumeEpi = `${boot.gs.epiNum}:${boot.gs.getEpiState(0)}`;
}

/**
 * @param {any} canvas
 * @param {any} startBtn
 * @param {any} newcycleBtn
 * @returns {any}
 */
export function mountRop6Storage(canvas, startBtn, newcycleBtn) {
  const storage = rop6Ph2EnsureStorage({ win: window });
  canvas.dataset.rop6Ph2Store = storage.mode === 'local' ? 'local' : `${storage.mode}:${storage.reason}`;
  const notice = rop6Ph2MountStorageNotice({ doc: document, canvas, storage });
  if (startBtn) startBtn.hidden = true;
  if (newcycleBtn) newcycleBtn.hidden = true;
  return { storage, notice };
}

/**
 * @param {any} p
 * @returns {any}
 */
export function mountRop6ShellDom(p) {
  let shell = document.getElementById('rop6-shell');
  if (!shell) {
    shell = document.createElement('div');
    shell.id = 'rop6-shell';
    shell.setAttribute('data-rop6-shell', '1');
    document.body.appendChild(shell);
  }
  shell.hidden = false;
  const paintShell = (lines) => {
    if (!p.gate.isCurrent(p.token)) return;
    shell.replaceChildren();
    for (const line of lines) {
      const row = document.createElement('p');
      row.setAttribute('data-rop6-line', line.key);
      row.textContent = `${line.key}: ${line.value}`;
      shell.appendChild(row);
    }
  };
  if (!document.getElementById('rop6-dp-style')) {
    const dpStyle = document.createElement('style');
    dpStyle.id = 'rop6-dp-style';
    dpStyle.textContent = 'html[data-pack="6"]:not([data-inspect="1"]) canvas#game{image-rendering:auto;}';
    document.head.appendChild(dpStyle);
  }
  return { shell, paintShell };
}

/**
 * @param {any} canvas
 * @returns {any}
 */
export function createRop6DpSurface(canvas) {
  const rop6DpCss = { w: 0, h: 0 };
  const rop6DpK = () => {
    const d = Number(typeof window !== 'undefined' ? window.devicePixelRatio : 1);
    return Number.isFinite(d) && d > 1 ? Math.min(2, d) : 1;
  };
  const rop6DpMount = (cssW, cssH) => {
    const k = rop6DpK();
    const bw = Math.ceil(cssW * k);
    const bh = Math.ceil(cssH * k);
    rop6DpCss.w = cssW;
    rop6DpCss.h = cssH;
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    canvas.dataset.rop6Backing = `${bw}x${bh}@${k}`;
    return k;
  };
  return { rop6DpCss, rop6DpK, rop6DpMount };
}

/**
 * @param {any} p
 * @returns {any}
 */
export function createRop6LoadingIndicator(p) {
  const { canvas, gate, token } = p;
  const rop6DpLoad = { active: true, recv: 0, expect: 0, frac: 0, frames: 0, raf: 0, art: 'refused:rop6-loading-art-unstaged' };
  const rop6DpRead = async (response) => {
    const len = Number(response.headers && response.headers.get('content-length'));
    const enc = response.headers && response.headers.get('content-encoding');
    if (Number.isFinite(len) && len > 0 && !enc) rop6DpLoad.expect += len;
    if (!response.body || typeof response.body.getReader !== 'function') {
      const whole = new Uint8Array(await response.arrayBuffer());
      rop6DpLoad.recv += whole.byteLength;
      return whole;
    }
    const reader = response.body.getReader();
    const parts = [];
    let n = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        n += value.byteLength;
        rop6DpLoad.recv += value.byteLength;
      }
    } finally {
      try { reader.releaseLock(); } catch { /* expected: an already released reader keeps its bytes */ }
    }
    const out = new Uint8Array(n);
    let at = 0;
    for (const part of parts) { out.set(part, at); at += part.byteLength; }
    return out;
  };
  const rop6DpLoadingStop = () => {
    rop6DpLoad.active = false;
    if (rop6DpLoad.raf) cancelAnimationFrame(rop6DpLoad.raf);
    rop6DpLoad.raf = 0;
    if (gate.isCurrent(token)) {
      canvas.dataset.rop6Loading = `off:${Math.round(rop6DpLoad.recv / 1024)}/${Math.round(rop6DpLoad.expect / 1024)}:${rop6DpLoad.frames}`;
    }
  };
  const rop6DpLoadingPaint = (lc) => {
    const W = canvas.width;
    const H = canvas.height;
    const f = rop6DpLoad.expect > 0 ? Math.min(1, rop6DpLoad.recv / rop6DpLoad.expect) : 0;
    rop6DpLoad.frac = Math.max(rop6DpLoad.frac, f);
    rop6DpLoad.frames += 1;
    lc.save();
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.fillStyle = '#000';
    lc.fillRect(0, 0, W, H);
    const bw = Math.round(W * 0.6);
    const bh = Math.max(4, Math.round(H * 0.02));
    const bx = Math.round((W - bw) / 2);
    const by = Math.round(H * 0.56);
    lc.fillStyle = '#2a2d34';
    lc.fillRect(bx, by, bw, bh);
    lc.fillStyle = '#c9ced8';
    if (rop6DpLoad.frac > 0) lc.fillRect(bx, by, Math.max(1, Math.round(bw * rop6DpLoad.frac)), bh);
    else lc.fillRect(bx + Math.round((bw - bw / 5) * (0.5 + 0.5 * Math.sin(rop6DpLoad.frames / 12))), by, Math.round(bw / 5), bh);
    const fs = Math.max(10, Math.round(H * 0.045));
    lc.font = `${fs}px sans-serif`;
    lc.textAlign = 'center';
    lc.textBaseline = 'alphabetic';
    const st = document.getElementById('status');
    lc.fillText(String((st && st.textContent) || '').slice(0, 40), W / 2, by - fs);
    lc.fillStyle = '#8a93a6';
    lc.fillText(`${(rop6DpLoad.recv / 1048576).toFixed(1)} MB`, W / 2, by + bh + fs * 1.6);
    lc.restore();
  };
  const rop6DpLoadingFrame = () => {
    rop6DpLoad.raf = 0;
    if (!rop6DpLoad.active || !gate.isCurrent(token)) { rop6DpLoadingStop(); return; }
    if (canvas.dataset.rop6State === 'refused') { rop6DpLoadingStop(); return; }
    const lc = canvas.getContext('2d');
    if (lc) rop6DpLoadingPaint(lc);
    canvas.dataset.rop6Loading = `on:${Math.round(rop6DpLoad.recv / 1024)}/${Math.round(rop6DpLoad.expect / 1024)}:${rop6DpLoad.frames}`;
    rop6DpLoad.raf = requestAnimationFrame(rop6DpLoadingFrame);
  };
  const start = () => { if (!rop6DpLoad.raf) rop6DpLoad.raf = requestAnimationFrame(rop6DpLoadingFrame); };
  return { rop6DpLoad, rop6DpRead, start, stop: rop6DpLoadingStop };
}

/**
 * @param {any} canvas
 * @param {any} notify
 * @param {any} paintShell
 * @returns {any}
 */
export function measureRop6Surface(canvas, notify, paintShell) {
  const rect = canvas.getBoundingClientRect();
  const surface = { width: Math.floor(rect.width), height: Math.floor(rect.height) };
  canvas.dataset.rop6Surface = `${surface.width}x${surface.height}`;
  if (Number.isInteger(surface.width) && Number.isInteger(surface.height) && surface.width > 0 && surface.height > 0) return surface;
  canvas.dataset.rop6State = 'refused';
  canvas.dataset.rop6Refusal = `rop6-surface-size-unknown (live rect ${surface.width}x${surface.height})`;
  notify('회색도시 2 — 화면 크기를 읽을 수 없습니다.');
  paintShell([{ key: 'surface', value: canvas.dataset.rop6Refusal }]);
  return null;
}

/**
 * @param {any} ctx2d
 * @returns {any}
 */
export function createRop6Measure(ctx2d) {
  const decoder = new TextDecoder();
  return (bytes, pos, len) => {
    ctx2d.font = '14px RoP6NanumGothic';
    return Math.floor(ctx2d.measureText(decoder.decode(bytes.subarray(pos, pos + len))).width);
  };
}

/**
 * Map a DOM pointer/touch event onto CSS canvas coordinates.
 * @param {any} canvas
 * @returns {(ev: any) => { x: number, y: number }}
 */
export function createRop6CanvasPoint(canvas) {
  return (ev) => {
    const r = canvas.getBoundingClientRect();
    const cx = ev.clientX != null ? ev.clientX : (ev.touches && ev.touches[0] ? ev.touches[0].clientX : r.left);
    const cy = ev.clientY != null ? ev.clientY : (ev.touches && ev.touches[0] ? ev.touches[0].clientY : r.top);
    return { x: Math.floor(cx - r.left), y: Math.floor(cy - r.top) };
  };
}

/**
 * @param {any} canvas
 * @returns {any}
 */
export function createRop6DsSet(canvas) {
  return (key, value) => {
    const v = String(value);
    if (canvas.dataset[key] !== v) canvas.dataset[key] = v;
  };
}

/**
 * @param {string} reason
 * @param {any} p
 * @returns {boolean}
 */
export function publishRop6GuestStop(reason, p) {
  if (!p.rb.stopGuest(reason)) return false;
  try { p.stepper.suspend(); } catch { /* expected: the tick guard still holds */ }
  try { if (!p.inspect) p.audioHost.hide(); } catch { /* expected: media stop is best-effort */ }
  try { if (typeof p.getHook() === 'function') p.getHook()(reason); } catch { /* expected: cancel never throws */ }
  return true;
}

/**
 * @param {any} audioHost
 * @param {boolean} inspect
 * @returns {any}
 */
export function createRop6AudioElementFn(audioHost, inspect) {
  return (domId) => {
    const found = document.getElementById(domId);
    if (found) return found;
    if (inspect) {
      return {
        id: domId, harnessProxy: true, src: '', loop: false, volume: 1, askedPlays: 0, askedPauses: 0,
        play() { this.askedPlays += 1; }, pause() { this.askedPauses += 1; } };
    }
    return audioHost.make(domId);
  };
}

/**
 * @returns {any}
 */
export function createRop6DrawableFn() {
  return async ({ key, w, h, rgba }) => {
    void key;
    const clamped = new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength);
    const image = new ImageData(clamped, w, h);
    if (typeof createImageBitmap === 'function') return createImageBitmap(image);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    cv.getContext('2d').putImageData(image, 0, 0);
    return cv;
  };
}

/**
 * @param {any} p
 * @returns {any}
 */
export function createRop6Ph2Landed(p) {
  return () => {
    if (!p.gate.isCurrent(p.token)) return;
    const s2 = p.boot.status();
    p.canvas.dataset.rop6Script = `${s2.script.chunks}/${s2.script.blocks}/${s2.script.commands}`;
    p.canvas.dataset.rop6Entry = `${s2.entry.bootBlock}->${s2.entry.target}:${s2.entry.targetShips ? 'ships' : 'absent'}`;
    if (!p.resumeBoot.gs && p.boot.assets.prefetchSet) p.boot.assets.prefetchSet(465, { prio: 1 }).catch(() => {});
  };
}

/**
 * @param {any} base
 * @param {any} accessors
 * @returns {any}
 */
export function createRop6SessionContext(base, accessors) {
  const c = { ...base };
  Object.defineProperties(c, {
    play: { get: accessors.getPlay, set: accessors.setPlay, enumerable: true, configurable: true },
    mode: { get: accessors.getMode, set: accessors.setMode, enumerable: true, configurable: true },
    tkRun: { get: accessors.getTkRun, set: accessors.setTkRun, enumerable: true, configurable: true },
    titleHosts: { get: accessors.getTitleHosts, enumerable: true, configurable: true },
  });
  return c;
}

/**
 * @param {any} profile
 * @param {any} publish
 * @param {any} canvas
 * @returns {void}
 */
export function publishRop6Ph2State(profile, publish, canvas) {
  if (profile) { publish(profile); profile.decoder.settled().then(() => publish(profile)); } else canvas.dataset.rop6Ph2Load = 'legacy';
}

/**
 * @param {any} boot
 * @param {any} p
 * @returns {void}
 */
export function scheduleRop6BootReady(boot, p) {
  if (boot.lateReady()) return;
  boot.ready().then(p.landed, (error) => { if (p.gate.isCurrent(p.token)) p.canvas.dataset.rop6Script = `refused:${p.refusalOf(error)}`; });
}

/**
 * @param {any} canvas
 * @param {any} boot
 * @returns {void}
 */
export function publishRop6BootStatus(canvas, boot) {
  const st = boot.status();
  canvas.dataset.rop6Census = `${st.census.fttContainers}/${st.census.imageSets}/${st.census.mp3}`;
  canvas.dataset.rop6Tables = `${st.tables.sets}/${st.tables.soundRows}`;
  canvas.dataset.rop6Script = `${st.script.chunks}/${st.script.blocks}/${st.script.commands}`;
  canvas.dataset.rop6Entry = `${st.entry.bootBlock}->${st.entry.target}:${st.entry.targetShips ? 'ships' : 'absent'}`;
}

/**
 * @param {any} p
 * @returns {Promise<any>}
 */
export async function bootRop6Session(p) {
  let boot = null;
  try {
    boot = await createRoP6Boot({ fetchJson: p.fetchJson6, fetchBytes: p.fetchBytes6, canvas: p.canvas, surface: p.surface, gameSwitch: p.resumeBoot.gs, setStatus: p.notify, patchPolicy: p.patchPolicy });
  } catch (error) {
    p.releasePatch();
    if (!p.gate.isCurrent(p.token)) { p.stopLoading(); return null; }
    p.canvas.dataset.rop6State = 'refused';
    p.canvas.dataset.rop6Refusal = p.refusalOf(error);
    p.notify('회색도시 2 — 자료를 읽지 못했습니다.');
    p.paintShell([{ key: 'boot', value: p.canvas.dataset.rop6Refusal }]);
    p.stopLoading();
    paintRoP6Refusal(p.canvas, '회색도시 2 — 자료를 읽지 못했습니다.', p.canvas.dataset.rop6Refusal);
    return null;
  }
  if (!p.gate.isCurrent(p.token)) { p.releasePatch(); p.stopLoading(); return null; }
  p.rop6DpMount(p.surface.width, p.surface.height);
  return boot;
}

/**
 * Wire the HTMLAudioElement `ended` hook to both title/game audio and Theater preview.
 * Keep this explicit so every media completion unducks BGM and advances Theater previews.
 * @param {any} audioHost
 * @param {{ getTitleHosts?: () => any, onTheaterEnded?: ((bus: number, slot: number) => void) | null }} [opts]
 * @returns {void}
 */
export function wireRop6AudioEndedHook(audioHost, opts = {}) {
  if (!audioHost || !audioHost.hooks) return;
  const { getTitleHosts = null, onTheaterEnded = null } = opts;
  audioHost.hooks.onEnded = (bus, slot) => {
    try {
      const th = typeof getTitleHosts === 'function' ? getTitleHosts() : null;
      if (th && th.audio && typeof th.audio.channelEnded === 'function') th.audio.channelEnded(bus, slot);
    } catch { /* expected: a refusal never throws into a media event */ }
    try {
      if (typeof onTheaterEnded === 'function') onTheaterEnded(bus, slot);
    } catch { /* expected: theater preview end is best-effort */ }
  };
}

/**
 * @param {any} p
 * @returns {Promise<any>}
 */
export async function createRop6TitleHostsBoot(p) {
  try {
    const titleHosts = await createRoP6TitleHosts({
      fetchBytes: p.fetchBytes6,
      fetchJson: p.fetchJson6,
      manifest: p.boot.manifest,
      tables: p.boot.tables,
      surface: p.boot.surface,
      session: null,
      createDrawable: p.createDrawable,
      createAudioElement: ({ domId }) => p.createAudioElement(domId),
      audioLogCap: ROP6_RB_AUDIO_LOG_CAP,
      patchPolicy: p.patchPolicy });
    titleHosts.formHost.enterForm(ROP6_TITLE_FORM_ID);
    p.onTitleHosts(titleHosts);
    const ob = p.boot.gameSwitch.option;
    titleHosts.audio.initFirstVolValue({ bgm: (ob[4] << 24) >> 24, eff: (ob[5] << 24) >> 24, voice: (ob[6] << 24) >> 24 });
    titleHosts.audio.setVibHost((ms) => {
      let ok = false;
      try { if (typeof navigator !== 'undefined' && navigator.vibrate) ok = Boolean(navigator.vibrate(ms)); } catch { /* expected: vibration unsupported */ }
      return ok;
    });
    wireRop6AudioEndedHook(p.audioHost, { getTitleHosts: () => titleHosts, onTheaterEnded: p.onAudioEnded || null });
    try { titleHosts.audio.playBgmBySheetId(471); } catch { /* expected: the title BGM is refused by name */ }
    const s = titleHosts.stats;
    p.canvas.dataset.rop6Title = `ready:${s.registered}/${s.groups}/${s.groupsPaintable}/${s.imageKeys}`;
    p.canvas.dataset.rop6State = 'title';
    return titleHosts;
  } catch (error) {
    p.canvas.dataset.rop6Title = `refused:${p.refusalOf(error)}`;
    return null;
  }
}

