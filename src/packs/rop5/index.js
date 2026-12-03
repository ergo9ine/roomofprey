/**
 * Pack 5 (`회색도시` / Gray City 1) canonical entry & host mount (`E5`, Phase 2C Wave 1).
 *
 * Extracted from `src/app.js` onto the shared `host-shell.js` contract so `?game=5`
 * boots lazily via dynamic `import()` without loading Packs 1–4 or Pack 6.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createHostShell, isPlainEscapeKey, navigateToPackSelector } from '../../platform/shell/host-shell.js';
import { createIndexedDbBackedStorage } from '../../platform/adapters/storage-idb.js';
import { clientToLogical } from '../../platform/primitives/viewport.js';
import { observeHostLayout } from '../../ui/gesture-gate.js';
import { ROP5_DESCRIPTOR } from './descriptor.js';
// [p5-H] Pack-5 scene boot (P5-H only): the game-5 controller over the staged
// pack-5 census. No RoP1/RoP2/RoP3/RoP4 path reads it.
import {
  createRoP5Boot,
  createRoP5PlayLoop,
  createRoP5TitleHosts,
  rop5DialFormGeometry,
  rop5HudFormGeometry,
  rop5LockPickFormGeometry,
  rop5MinigameFormGeometry,
  rop5MontageFormGeometry,
  rop5RouterForms,
  rop5ScratchFormGeometry,
  ROP5_DATA_BASE,
  ROP5_DESIGN_SURFACE,
  ROP5_INTRO_FORM_ID,
  ROP5_PLAY_ENTRY_BLOCK,
  ROP5_PLAY_NEWGAME_REQ,
  ROP5_TITLE_FONTS,
} from './core/boot.js'; // [p5-AA] router-form parse leg
import { ROP5_TITLE_BGM_ID } from './core/audio.js';
import {
  getActiveRoP5PatchPolicy,
  resolveRoP5PatchPolicy,
  setActiveRoP5PatchPolicy,
} from './core/patches/policy.js';
import { ROP5_SAVE_NS, rop5ListSavedChapters } from './core/save.js';
// [p5-GA] FB H2: the staged map-edge table builder, used once at play-loop
// mount to arm the defOffset a live chapter crossing would carry (LoadField
// @0x14f145 reads `[mapRec+0x58]`). Import-only — the table is the field lane's.
import { createRoP5MapEdgeTable, parseRoP5SlmIndex } from './render/field.js';
// [p5-AA] X-H2 mount (P5-X router over the real parsed forms): the play loop
// answers the VM `popup` park and the corner panels through it. Record:
// `.analysis/rop5/audit/X-touch.md` §2; router.js itself is P5-X's.
import { createRoP5FormRouter } from './ui/router.js';
// [p5-HA] GC-H2/GD-H4: the world-map node-select model. `startRoP5` mounts the
// route screen with `buildRouteNodes(boot.tables, offlineFreshProgress(...))` so
// the between-chapters crossing the phone lane proved by tap is HOST-supplied in
// the desktop lane too (was `rop5-host-route-model-unmounted`). screens.js owns
// the model; index.js only feeds it the shipped SET_32 + the offline-open policy.
import { buildRouteNodes, buildRoP5CollectionState, offlineFreshProgress } from './ui/screens.js';

export { ROP5_DESCRIPTOR };

const ROP5_BOOT_OPTIONS = new WeakMap();

function acquireRoP5PatchPolicy(hostShell, directOpts) {
  const bootOpts = hostShell ? (ROP5_BOOT_OPTIONS.get(hostShell) ?? directOpts ?? null) : (directOpts ?? null);
  if (hostShell) ROP5_BOOT_OPTIONS.delete(hostShell);
  const policy = resolveRoP5PatchPolicy(bootOpts);
  const prev = getActiveRoP5PatchPolicy();
  const changed = policy !== prev;
  if (changed) setActiveRoP5PatchPolicy(policy);
  return { prev, changed, policy };
}

function releaseRoP5PatchPolicy(patchCtx) {
  if (patchCtx?.changed && patchCtx.prev) {
    setActiveRoP5PatchPolicy(patchCtx.prev);
  }
}

function createRoP5LiveCollectionProvider(tables, getPlay) {
  return () => buildRoP5CollectionState(
    tables,
    (cat, idx) => Boolean(getPlay()?.collectionOf?.(cat, idx) > 0),
  );
}

function rop5ReturnToIntroForm(boot, canvas) {
  boot.enterIntro();
  canvas.dataset.rop5Form = String(ROP5_INTRO_FORM_ID);
  canvas.dataset.rop5FormState = 'open';
  canvas.dataset.rop5State = 'title';
  boot.tick();
  const painted = boot.paintFrame();
  canvas.dataset.rop5Paint = painted.painted === true ? 'painted' : 'structure-only';
}

/** [p5-I] Pack-5 title helpers: staged-RGBA drawables, frame-owned audio
 *  elements, and the RBB branch one-liner for the published state. */
async function rop5CreateDrawable({ key, w, h, rgba }) {
  void key;
  const clamped = new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  const image = new ImageData(clamped, w, h);
  if (typeof createImageBitmap === 'function') return createImageBitmap(image);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  cv.getContext('2d').putImageData(image, 0, 0);
  return cv;
}

/** [p5-I] Pack-5-owned `<audio>` element (created once per domId). Mounted
 *  in a persistent `#rop5-audio` container: the `#rop5-shell` status lines
 *  repaint via `replaceChildren` and would wipe shell-mounted elements. */
function rop5CreateAudioElement(frame, domId, muted = false) {
  void frame;
  const flag = Boolean(muted);
  const found = document.getElementById(domId);
  if (found) {
    found.muted = flag;
    return found;
  }
  let box = document.getElementById('rop5-audio');
  if (!box) {
    box = document.createElement('div');
    box.id = 'rop5-audio';
    box.setAttribute('data-rop5-audio', '1');
    box.hidden = true;
    document.body.appendChild(box);
  }
  const el = document.createElement('audio');
  el.id = domId;
  el.setAttribute('data-rop5-audio', domId);
  el.preload = 'auto';
  el.muted = flag;
  box.appendChild(el);
  return el;
}

/** [p5-M] Offline Intro menu policy (PORT-PLAN §10: chapter-open answers
 *  open, consumables owned): the Intro RBB buttons reach `__Proc_NewGame`
 *  (CODE 0x15a108 branch @0x15ada4/@0x15af4a) instead of the fresh-menu
 *  CostCash IAP popup. A labelled policy constant — the native bytes are
 *  server-fed (`NetCB_InitIntro`), never reversed; `b25b` stays 0 (network
 *  leg, not the CostFilm/CostToken arms). */
export const ROP5_PLAY_NEWGAME_MENU = Object.freeze({ b234: 1, b235: 0, b25b: 0 });

/** One-line RBB branch summary for `dataset.rop5NewGame`. */
export function rop5BranchSummary(branch) {
  if (!branch || typeof branch !== 'object') return 'none';
  if (branch.kind === 'popup') return `popup:${branch.popup}`;
  if (branch.kind === 'network') return `network:0x${Number(branch.req).toString(16)}:${branch.next?.status ?? '?'}`;
  if (branch.kind === 'replay') return 'replay:rop5-replay-unported';
  if (branch.closed === true) return 'closed';
  return branch.kind ?? 'none';
}

function rop5MountStorageNotice(message) {
  if (typeof document === 'undefined' || !document.body) return;
  let banner = document.getElementById('rop5-storage-notice');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'rop5-storage-notice';
    banner.setAttribute('role', 'status');
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;padding:6px 12px;'
      + 'background:rgba(32,20,16,0.92);color:#f4dfbe;font:12px/1.4 sans-serif;'
      + 'text-align:center;pointer-events:none;border-bottom:1px solid #8a6440;';
    document.body.appendChild(banner);
  }
  banner.textContent = message;
  banner.hidden = false;
}

function rop5ClearStorageNotice() {
  if (typeof document === 'undefined') return;
  const banner = document.getElementById('rop5-storage-notice');
  if (banner) banner.remove();
}

async function rop5InitStorage(canvas, notify, onError = null) {
  const storage = createIndexedDbBackedStorage({
    dbName: 'roomofprey5-saves',
    storeName: 'kv',
    prefix: ROP5_SAVE_NS,
    onError: typeof onError === 'function' ? onError : undefined,
    onNotice: (info) => {
      const msg = typeof info === 'string' ? info : (info?.text ?? '');
      if (msg) {
        rop5MountStorageNotice(msg);
        notify(msg);
      }
    },
  });
  await storage.ready;
  const st = storage.status();
  canvas.dataset.rop5Store = st.mode === 'memory'
    ? `memory:${st.reason ?? 'unavailable'}`
    : st.mode;
  return storage;
}

function rop5ProjectCanvasPx(canvas, designSurface, event) {
  const live = canvas.getBoundingClientRect();
  const logicalW = Number(designSurface?.width) > 0 ? Number(designSurface.width) : ROP5_DESIGN_SURFACE.width;
  const logicalH = Number(designSurface?.height) > 0 ? Number(designSurface.height) : ROP5_DESIGN_SURFACE.height;
  const pt = clientToLogical(event.clientX, event.clientY, live, logicalW, logicalH);
  if (pt) return { x: Math.floor(pt.x), y: Math.floor(pt.y) };
  return {
    x: Math.floor(((event.clientX - live.left) * logicalW) / Math.max(1, live.width)),
    y: Math.floor(((event.clientY - live.top) * logicalH) / Math.max(1, live.height)),
  };
}

function rop5CleanAudioDom() {
  try {
    const box = typeof document !== 'undefined' ? document.getElementById('rop5-audio') : null;
    if (!box) return;
    for (const el of box.querySelectorAll('audio')) {
      try { el.pause(); } catch { /* best-effort */ }
      try { el.onended = null; el.onerror = null; } catch { /* best-effort */ }
      try { el.src = ''; el.removeAttribute('src'); el.load(); } catch { /* best-effort */ }
    }
    box.remove();
  } catch { /* non-DOM harness */ }
}

async function rop5LoadBootAssets(fetchBytes5, boot, canvas, notify, onError = null) {
  const [dial, hud, lockpick, scratch, roll, keypad, montage, storage] = await Promise.all([
    rop5DialFormGeometry(fetchBytes5, boot.surface),
    rop5HudFormGeometry(fetchBytes5, boot.surface),
    rop5LockPickFormGeometry(fetchBytes5, boot.tables, boot.surface),
    rop5ScratchFormGeometry(fetchBytes5, boot.surface),
    rop5MinigameFormGeometry(fetchBytes5, 41, boot.surface),
    rop5MinigameFormGeometry(fetchBytes5, 40, boot.surface),
    rop5MontageFormGeometry(fetchBytes5, boot.tables, boot.surface),
    rop5InitStorage(canvas, notify, onError),
  ]);
  return { dial, hud, lockpick, scratch, roll, keypad, montage, storage };
}

function rop5BuildRouteModel(tables) {
  try {
    const zero = { '-1': 0 };
    for (let i = 0; i < 25; i += 1) zero[i] = 0;
    return buildRouteNodes(
      tables,
      offlineFreshProgress({ curChapter: 0, completion: zero }),
    );
  } catch {
    return null;
  }
}

const ROP5_FONT_SPECS_BY_FAMILY = Object.freeze({
  RoP5Yba: Object.freeze(['38px "RoP5Yba"', '28px "RoP5Yba"']),
  RoP5NanumGothic: Object.freeze(['20px "RoP5NanumGothic"', '14px "RoP5NanumGothic"', 'bold 14px "RoP5NanumGothic"']),
});

function specsForRoP5TitleFont(font) {
  return ROP5_FONT_SPECS_BY_FAMILY[font.family] ?? [`14px "${font.family}"`, `bold 14px "${font.family}"`];
}

async function rop5LoadTitleFonts(canvas, refusalOf) {
  try {
    const probe = '회색도시';
    await Promise.all(ROP5_TITLE_FONTS.flatMap((font) => (
      specsForRoP5TitleFont(font).map((spec) => document.fonts.load(spec, probe))
    )));
    const missing = ROP5_TITLE_FONTS.filter((f) => (
      specsForRoP5TitleFont(f).some((spec) => !document.fonts.check(spec, probe))
    ));
    canvas.dataset.rop5Font = missing.length === 0
      ? 'loaded'
      : `refused:rop5-font-missing (${missing.map((f) => f.file).join(',')})`;
  } catch (error) {
    canvas.dataset.rop5Font = `refused:rop5-font-missing (${refusalOf(error)})`;
  }
}

function rop5RestoreSavedLanes(rop5Play, storage, canvas, refusalOf) {
  try {
    const chapters = rop5ListSavedChapters(storage, 'dg');
    if (chapters.length === 0) {
      canvas.dataset.rop5Restored = 'fresh';
      return;
    }
    const r = rop5Play.restoreSave(chapters);
    canvas.dataset.rop5Restored = r.bgmResume
      ? `saved:dg.${r.bgmResume.chapter}:bgm${r.bgmResume.id}`
      : `saved:chapters:${chapters.join(',')}`;
    if (r.position) {
      // [p5-Y] The port's in-chapter position lane read back: the
      // reload can resume inside the saved chapter (scene-head re-entry).
      canvas.dataset.rop5PlayPos = `saved:${r.position.chapter}:${r.position.block}`;
    }
  } catch (error) {
    canvas.dataset.rop5Restored = `refused:${refusalOf(error)}`;
  }
}

function publishRoP5SaveFailure(canvas, notify, sf) {
  if (!sf) return;
  const keys = Array.isArray(sf.keys) && sf.keys.length ? sf.keys.join(',') : '-';
  const reason = String(sf.reason ?? 'save-failed').slice(0, 120);
  canvas.dataset.rop5PlaySaveFailure = `${sf.via ?? 'save'}:${sf.saveType ?? 'null'}:${keys}:${reason}`;
  if (typeof notify === 'function') notify(`회색도시 — 저장 실패 (${reason})`);
}

function createRoP5StorageErrorReporter({ isCurrent, canvas, notify, getPlay }) {
  let pending = null;
  const dispatch = (sf) => {
    publishRoP5SaveFailure(canvas, notify, sf);
    const play = getPlay();
    if (play && typeof play.noteSaveFailure === 'function') {
      play.noteSaveFailure(sf);
      return true;
    }
    return false;
  };
  return {
    onError: (info) => {
      if (!isCurrent()) return;
      const sf = {
        via: info?.op ? `idb:${info.op}` : 'idb',
        saveType: null,
        keys: info?.key ? [String(info.key)] : [],
        reason: info?.reason ?? 'idb-commit-failed',
      };
      if (!dispatch(sf)) pending = sf;
    },
    flushPending: () => {
      if (!pending) return;
      if (dispatch(pending)) pending = null;
    },
  };
}

function syncRoP5AudioDomMuted(muted) {
  const flag = Boolean(muted);
  if (typeof document === 'undefined') return;
  const box = typeof document.getElementById === 'function' ? document.getElementById('rop5-audio') : null;
  const nodes = box && typeof box.querySelectorAll === 'function' ? [...box.querySelectorAll('audio')] : [];
  const bgmEl = typeof document.getElementById === 'function' ? document.getElementById('rop5-bgm') : null;
  if (bgmEl && !nodes.includes(bgmEl)) nodes.push(bgmEl);
  for (const el of nodes) el.muted = flag;
}

function syncRoP5SoundButtonUi(button, muted) {
  if (!button) return;
  button.textContent = muted ? '소리 꺼짐' : '소리 켜짐';
  button.setAttribute('aria-pressed', String(!muted));
}

function bindRoP5SoundButton({ button, signal, isActive, onToggle }) {
  let muted = false;
  syncRoP5SoundButtonUi(button, muted);
  syncRoP5AudioDomMuted(muted);
  if (button && typeof button.addEventListener === 'function') {
    const opts = signal ? { signal } : undefined;
    button.addEventListener('click', () => {
      if (isActive && !isActive()) return;
      muted = !muted;
      syncRoP5SoundButtonUi(button, muted);
      syncRoP5AudioDomMuted(muted);
      onToggle?.(muted);
    }, opts);
  }
  return {
    isMuted: () => muted,
  };
}

function rop5FlushFirstAudio(audio) {
  try {
    if (audio && typeof audio.firstGesture === 'function') audio.firstGesture();
  } catch (err) {
    void err; // BGM state stays observable via syncRoP5BgmDataset; queued input drains normally.
  }
}

const ROP5_BGM_ACTIVE_STATES = new Set(['playing', 'deferred', 'starting']);
const ROP5_BGM_STOPPED_STATES = new Set(['stopped', 'idle', 'silent']);

function readRoP5BgmStateStr(audio) {
  const bgmState = audio?.bgmState?.();
  return typeof bgmState?.state === 'string' ? bgmState.state : '';
}

function bgmChannelHasTrack(ch0) {
  return Boolean(ch0 && (ch0.playing || ch0.index >= 0));
}

function isBgmActiveState(hasTrack, stateStr) {
  return hasTrack || ROP5_BGM_ACTIVE_STATES.has(stateStr);
}

function isBgmPausedState(suspended, stateStr, bgmEl) {
  if (suspended || stateStr === 'paused') return true;
  return stateStr === 'playing' && Boolean(bgmEl?.paused);
}

function resolveRoP5BgmChannelState(audio, suspended, bgmEl) {
  const stateStr = readRoP5BgmStateStr(audio);
  const ch0 = audio?.snapshot?.()?.ch?.[0];
  const hasTrack = bgmChannelHasTrack(ch0);
  if (stateStr.startsWith('refused:') && (!ch0 || hasTrack)) return stateStr;
  if ((ch0 && !hasTrack) || ROP5_BGM_STOPPED_STATES.has(stateStr)) return 'stopped';
  if (!isBgmActiveState(hasTrack, stateStr)) return stateStr === 'paused' ? 'paused' : 'stopped';
  return isBgmPausedState(suspended, stateStr, bgmEl) ? 'paused' : 'playing';
}

function resolveRoP5BgmState(opts = {}) {
  const { audio, suspended = false, refusal = null, muted = false, bgmEl = null } = opts;
  if (refusal) {
    const msg = String(refusal);
    return msg.startsWith('refused:') ? msg : `refused:${msg}`;
  }
  if (muted || audio?.isMuted?.()) return 'muted';
  return resolveRoP5BgmChannelState(audio, suspended, bgmEl);
}

function syncRoP5BgmDataset(canvas, audio, refusal = null, muted = false, suspended = false) {
  const bgmEl = typeof document !== 'undefined' && typeof document.getElementById === 'function'
    ? document.getElementById('rop5-bgm')
    : null;
  canvas.dataset.rop5Bgm = resolveRoP5BgmState({ audio, suspended, refusal, muted, bgmEl });
}

function rop5RefreshShellBgmLine(shell, bgmValue) {
  const row = shell?.querySelector?.('[data-rop5-line="bgm"]');
  if (row) row.textContent = `bgm: ${bgmValue}`;
}

async function rop5LoadMapEdgeTable(fetchBytes5, concurrency = 24) {
  try {
    const rawIdx = await fetchBytes5('blobs/slm.png/0.bin');
    const index = rawIdx instanceof Uint8Array ? rawIdx : new Uint8Array(rawIdx);
    const { count } = parseRoP5SlmIndex(index);
    const records = new Array(count);
    for (let base = 0; base < count; base += concurrency) {
      const end = Math.min(count, base + concurrency);
      const batch = [];
      for (let slot = base; slot < end; slot += 1) {
        batch.push(fetchBytes5(`blobs/slm.png/1_${slot}.bin`).then((raw) => {
          records[slot] = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
        }));
      }
      await Promise.all(batch);
    }
    return createRoP5MapEdgeTable({ index, readRecord: (slot) => records[slot] });
  } catch {
    return null;
  }
}

function syncRoP5InspectLayout(canvas, shell) {
  if (!shell?.style) return false;
  const inspect = typeof document !== 'undefined' && document.documentElement?.dataset?.inspect === '1';
  shell.style.marginLeft = '';
  if (!inspect || shell.hidden || !canvas) return false;
  if (typeof canvas.getBoundingClientRect !== 'function' || typeof shell.getBoundingClientRect !== 'function') {
    return false;
  }
  const cr = canvas.getBoundingClientRect();
  const sr = shell.getBoundingClientRect();
  if (!(cr.width > 0 && cr.height > 0 && sr.width > 0 && sr.height > 0)) return false;
  if (sr.top < cr.bottom && cr.right > sr.left + 1 && sr.right > cr.left + 1) {
    shell.style.marginLeft = `${Math.ceil(cr.right - sr.left) + 12}px`;
    return true;
  }
  return false;
}

function syncRoP5CanvasBackingSize(canvas) {
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') {
    return { changed: false, valid: false };
  }
  const rect = canvas.getBoundingClientRect();
  const width = Math.floor(rect.width);
  const height = Math.floor(rect.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return { changed: false, valid: false };
  }
  const changed = canvas.width !== width || canvas.height !== height;
  if (changed) {
    canvas.width = width;
    canvas.height = height;
  }
  canvas.dataset.rop5Surface = `${width}x${height}`;
  return { changed, valid: true };
}

/**
 * [p5-H] Pack-5 host mount over the shared host shell.
 * Browser-adaptive live surface rect sizing (`canvas.getBoundingClientRect()`)
 * mirrors `cflOpenglSurface::flSetup` CODE 0x1bb898; the pack-5 frame CSS
 * renders the 960x640 Intro 1:1.
 */
export async function startRoP5(hostShell = null) {
  const host = hostShell ?? createHostShell({ pack: ROP5_DESCRIPTOR });
  const rop5PatchCtx = acquireRoP5PatchPolicy(hostShell, arguments[1] ?? null);
  let rop5Play = null;
  const {
    canvas,
    startBtn,
    newcycleBtn,
    gate,
    issueRequest,
    notify,
    reportError,
    shouldSkipVisibleBlurForFocusLoss,
  } = host;
  const sessionAbort = typeof AbortController === 'function' ? new AbortController() : null;
  const listenerOpts = sessionAbort ? { signal: sessionAbort.signal } : undefined;
  const abortRoP5Start = () => {
    try { sessionAbort?.abort(); } catch { /* expected: AbortController teardown is best-effort */ }
    releaseRoP5PatchPolicy(rop5PatchCtx);
  };
  const token = issueRequest();
  try {
    notify('회색도시 자료를 불러오는 중…');
    canvas.dataset.game = '5';
    canvas.dataset.rop5State = 'boot';
    canvas.dataset.rop5PatchMode = rop5PatchCtx.policy.mode;
    if (startBtn) startBtn.hidden = true;
    if (newcycleBtn) newcycleBtn.hidden = true;

    // ---- pack-5-owned title shell (DOM only under ?game=5) ----
    let shell = document.getElementById('rop5-shell');
    if (!shell) {
      shell = document.createElement('div');
      shell.id = 'rop5-shell';
      shell.setAttribute('data-rop5-shell', '1');
      document.body.appendChild(shell);
    }
    shell.hidden = false;
    const paint = (title, lines) => {
      if (!gate.isCurrent(token)) return;
      shell.replaceChildren();
      const head = document.createElement('p');
      head.textContent = title;
      shell.appendChild(head);
      for (const line of lines) {
        const row = document.createElement('p');
        row.setAttribute('data-rop5-line', line.key);
        row.textContent = `${line.key}: ${line.value}`;
        shell.appendChild(row);
      }
    };
    const refusalOf = (error) => String(error?.message ?? error).slice(0, 300);

    // ---- live surface (the flSetup CODE 0x1bb898 analog: size BEFORE loads,
    // like native, where the Java surface predates InitOnStartUp) ----
    const rect = canvas.getBoundingClientRect();
    const surface = {
      width: Math.floor(rect.width),
      height: Math.floor(rect.height),
    };
    canvas.dataset.rop5Surface = `${surface.width}x${surface.height}`;
    if (!Number.isInteger(surface.width) || !Number.isInteger(surface.height)
      || surface.width <= 0 || surface.height <= 0) {
      canvas.dataset.rop5State = 'refused';
      canvas.dataset.rop5Refusal = 'rop5-surface-size-unknown (live rect is '
        + `${surface.width}x${surface.height}; native sizes from the Java surface)`;
      notify('회색도시 — 화면 크기를 읽을 수 없습니다.');
      paint('회색도시 — 대기', [{ key: 'surface', value: canvas.dataset.rop5Refusal }]);
      shell._rop5Host = Object.freeze({
        status: () => ({ state: 'refused', refusal: canvas.dataset.rop5Refusal }),
      });
      abortRoP5Start();
      return;
    }
    canvas.width = surface.width;
    canvas.height = surface.height;

    // Pack-5 fetchers (base rides ROP5_DATA_BASE from core/boot.js).
    const fetchJson5 = async (rel) => {
      const response = await fetch(new URL(`${ROP5_DATA_BASE}${rel}`, location.href));
      if (!response.ok) throw new Error(`자료를 불러오지 못했습니다: ${rel}`);
      return response.json();
    };
    const fetchBytes5 = async (rel) => {
      const response = await fetch(new URL(`${ROP5_DATA_BASE}${rel}`, location.href));
      if (!response.ok) throw new Error(`자료를 불러오지 못했습니다: ${rel}`);
      return new Uint8Array(await response.arrayBuffer());
    };

    // [p5-I] Live hosts object: the boot reads seams per call, so the title
    // hosts attach after the census/tables/script legs resolve.
    const rop5Hosts = {};
    let boot = null;
    const rop5SoundCtrl = bindRoP5SoundButton({
      button: typeof document !== 'undefined' && typeof document.getElementById === 'function'
        ? document.getElementById('btn-sound')
        : null,
      signal: sessionAbort?.signal,
      isActive: () => gate.isCurrent(token) && Boolean(boot),
      onToggle: (muted) => {
        rop5Hosts.audio?.setMuted?.(muted);
        if (!muted && !boot?.suspendedOf?.()) rop5FlushFirstAudio(rop5Hosts.audio);
        syncRoP5BgmDataset(canvas, rop5Hosts.audio, null, muted, boot?.suspendedOf?.());
        rop5RefreshShellBgmLine(shell, canvas.dataset.rop5Bgm ?? 'none');
      },
    });
    try {
      boot = await createRoP5Boot({
        fetchJson: fetchJson5,
        fetchBytes: fetchBytes5,
        canvas,
        surface,
        setStatus: notify,
        hosts: rop5Hosts, // [p5-I] the title mount's host bundle
      });
    } catch (error) {
      if (!gate.isCurrent(token)) { abortRoP5Start(); return; }
      canvas.dataset.rop5State = 'refused';
      canvas.dataset.rop5Refusal = refusalOf(error);
      notify('회색도시 — 자료를 읽지 못했습니다.');
      paint('회색도시 — 대기', [{ key: 'boot', value: canvas.dataset.rop5Refusal }]);
      shell._rop5Host = Object.freeze({
        status: () => ({ state: 'refused', refusal: canvas.dataset.rop5Refusal }),
      });
      abortRoP5Start();
      return;
    }
    if (!gate.isCurrent(token)) { abortRoP5Start(); return; }
    canvas.dataset.rop5State = 'title';
    delete canvas.dataset.rop5Refusal;
    {
      const st = boot.status();
      canvas.dataset.rop5Census = `${st.census.packEntries}/${st.census.imageSets}/${st.census.stagedImages}/${st.census.mp3}`;
      canvas.dataset.rop5Tables = `${st.tables.sets}/${st.tables.soundRows}`;
      canvas.dataset.rop5Script = `${st.script.chunks}/${st.script.blocks}/${st.script.commands}`;
    }
    // [p5-I] Title publishes start at 'none'; every leg below moves them.
    canvas.dataset.rop5Title = 'none';
    canvas.dataset.rop5Font = 'none';
    canvas.dataset.rop5Fire = 'none';
    canvas.dataset.rop5Sfx = 'none';
    canvas.dataset.rop5Popup = 'none';
    canvas.dataset.rop5NewGame = 'none';
    canvas.dataset.rop5FormState = 'none';
    // [p5-I] Real title hosts over staged bytes (form+paint+BGM). A missing
    // asset refuses by name here; the legs below then refuse through it.
    let rop5Assets = null; // [p5-AA] P5-V loader handle (set by the title hosts), consumed by the play loop's art cache
    // Canonical 960x640 design surface: all forms, scenes, router modals, HUD,
    // and touch hit-testing operate in 960x640 while `canvas.width x height`
    // matches the live backing rect (`rop5Surface`) via uniform 2D transform.
    const designSurface = ROP5_DESIGN_SURFACE;
    let rop5TitleBuilt = null;
    try {
      const built = await createRoP5TitleHosts({
        fetchJson: fetchJson5,
        fetchBytes: fetchBytes5,
        manifest: boot.manifest, // [p5-Y] P5-V loader rides the boot's fetched manifest (V-assets §6)
        tables: boot.tables,
        surface: designSurface,
        menuState: ROP5_PLAY_NEWGAME_MENU, // [p5-M] offline-owned policy (§10)
        // [p5-M] The VM seam half: `fireScript` mirrors
        // `cGameManager::FireScript` CODE 0x10a295 through the play loop
        // (declared below; the closure runs only on input, after mount).
        vm: {
          fireScript: (id) => {
            if (!rop5Play) throw new Error('rop5-play-unavailable (play loop refused: see dataset.rop5Play)');
            return rop5Play.startBlock(id);
          },
        },
        createDrawable: rop5CreateDrawable,
        createAudioElement: ({ domId }) => rop5CreateAudioElement(shell, domId, rop5SoundCtrl.isMuted()),
        patchPolicy: rop5PatchCtx.policy,
      });
      rop5TitleBuilt = built;
      rop5Hosts.formHost = built.formHost;
      rop5Hosts.painters = built.painters;
      rop5Hosts.audio = built.audio;
      rop5Assets = built.assets ?? null; // [p5-AA] Z-H1/Z-H2 art: the P5-V loader rides the play loop's paint cache
      const s = built.stats;
      canvas.dataset.rop5Title = `ready:${s.registered}/${s.spriteCtrls}/${s.spriteSets}/${s.imageKeys}`;
    } catch (error) {
      canvas.dataset.rop5Title = `refused:${refusalOf(error)}`;
    }
    // [p5-AA] X-H2 + X-H4 + Z-H1/Z-H2 mount: the P5-X form router over the
    // REAL parsed gameui forms (route/options/SystemMenu/GameMenu/CommonPopup)
    // gives the play loop its player-facing release surfaces — the `popup`
    // park answers by tap (@0x12e400 SelectYesNo, dismissal @0x12e314), the
    // corner panels reach the GameMenu (state-5 arm @0x150a2c), and the route
    // OptionBtn leg persists the user lane (SaveDataType(4) @0x16009e). The
    // router never throws: unported destinations record by name (X-touch §2).
    let rop5Router = null;
    try {
      const forms = await rop5RouterForms(fetchBytes5);
      // [p5-HA] GC-H2/GD-H4: build the world-map node model from the shipped
      // SET_32 SUBCHAPTER + the offline-open chapter policy, so `open('route')`
      // mounts a finger-tappable tile per playable node in the DESKTOP lane too.
      // `selectRouteNode` carries the tapped node's SET_32 `index` (0..15) and
      // the boot drain crosses via ROP5_ROUTE_HEADS — the model is data, never a
      // guessed block. A build failure (no SET_32) leaves `route` null and the
      // route keeps only its native menu rows (unchanged), never a throw.
      const rop5RouteModel = rop5BuildRouteModel(boot.tables);
      rop5Router = createRoP5FormRouter({
        forms,
        route: rop5RouteModel, // [p5-HA] GC-H2/GD-H4: the host-mounted node model
        collection: createRoP5LiveCollectionProvider(boot.tables, () => rop5Play),
        surface: designSurface,
        save: (info) => (rop5Play
          ? rop5Play.doSave({ ...info, via: 'router', nativeVia: info.via })
          : { saved: false, refusal: 'rop5-play-unavailable' }),
        audio: rop5Hosts.audio ?? null,
        onProfileClose: (viewed) => rop5Play?.closeProfileMenu?.(viewed),
      });
      // [p5-HA] the router's mount marker now reports whether the route model
      // reached it, so a world-map crossing that silently lost its nodes is
      // visible from the page instead of only from a refusal.
      canvas.dataset.rop5FormRouter = `mounted:${Object.keys(forms).length}${rop5RouteModel ? ':route-nodes' : ''}`;
    } catch (error) {
      canvas.dataset.rop5FormRouter = `refused:${refusalOf(error)}`;
    }
    const rop5Art = rop5Assets ? {
      loadSetBytes: async (setNo) => fetchBytes5(`blobs/sprite.png/1_${setNo}.bin`),
      loadImage: async (set, img) => rop5Assets.loadImage(set, img),
      createDrawable: rop5CreateDrawable,
    } : null;
    // [p5-M] Play loop over the booted script streams + the title audio
    // executor (one shared sound engine; `.analysis/rop5/audit/M-play.md`):
    // New Game fires the proven boot entry block through the cflScript
    // session; frames pump once per rAF (one `cEnvironmentScript::Run` per
    // `cGameManager::Run` frame — J-vm §1, never an invented tick rate).
    // [p5-GA] FB H2: build the staged node->scene MAP EDGE once from the slm
    // index (`blobs/slm.png/0.bin`) + its per-slot records (Construct
    // @0x196962 reads blob+0x1c, LoadField @0x14f145 arms it). The play loop
    // uses it ONLY to arm the defOffset a live chapter crossing would carry —
    // the node->scene edge is DATA, never a guess, and the census seeds from
    // the same source (regen-seams). Missing bytes -> table absent -> enterChapter
    // keeps the caller-named-head contract, exactly as before.
    // [p5-GA] FB H2: build the staged map-edge table from blobs/slm.png with
    // bounded concurrency in parallel with boot asset loading (falls back to
    // null only on fetch/parse refusal).
    const rop5StorageErrors = createRoP5StorageErrorReporter({
      isCurrent: () => gate.isCurrent(token),
      canvas,
      notify,
      getPlay: () => rop5Play,
    });
    // [G-MG-7 audit] form-42 dial + form-1 HUD + minigame geometries + IndexedDB save storage.
    const [rop5MapEdge, rop5AssetsBoot] = await Promise.all([
      rop5LoadMapEdgeTable(fetchBytes5),
      rop5LoadBootAssets(
        fetchBytes5,
        { ...boot, surface: designSurface },
        canvas,
        notify,
        rop5StorageErrors.onError,
      ),
    ]);
    const rop5Storage = rop5AssetsBoot.storage;
    if (!gate.isCurrent(token)) { rop5Storage.close(); abortRoP5Start(); return; }
    canvas.dataset.rop5Adaptive = 'browser-adaptive';
    try {
      rop5Play = createRoP5PlayLoop({
        boot,
        tables: boot.tables,
        audio: rop5Hosts.audio,
        surface: designSurface,
        storage: rop5Storage,
        patchPolicy: rop5PatchCtx.policy,
        hudForm: rop5AssetsBoot.hud,
        now: () => performance.now(),
        router: rop5Router, // [p5-AA] X-H2/X-H4
        art: rop5Art, // [p5-AA] Z-H1/Z-H2
        lockpickGeometry: rop5AssetsBoot.lockpick,
        scratchGeometry: rop5AssetsBoot.scratch,
        rollGeometry: rop5AssetsBoot.roll,
        keypadGeometry: rop5AssetsBoot.keypad,
        montageGeometry: rop5AssetsBoot.montage,
        mapEdge: rop5MapEdge, // [p5-GA] FB H2 (staged blobs/slm.png; null only on fetch failure)
        // [p5-HA] QTE item 4: the collision centre `[elem+0xc]/[+0x10]` is written
        // ONLY by the element's Draw @0x11d768 (an art leg, never an op operand),
        // so the HOST owns it. The engine centres the state sprite + the rush/
        // release parent-Timer press target at (W>>1, H>>1) (`GameQuickTimeEvent::
        // Draw` @0x11df26-3c), which is where a real tap lands. Supplying it lets
        // the byte-settled verdict machine mount (rate is op-derived 288/argv[1]
        // @0x11d72e-3a); the outcome is a REAL win/loss from the player's own
        // presses, never a free win.
        qteCenter: () => ({
          cx: designSurface.width >> 1,
          cy: designSurface.height >> 1,
        }),
        // [G-MG-7 audit] the dial centre/cancel rect are form-42 element
        // data (cusDialProc [this+0x88], cancel panel [this+0x128]);
        // rop5DialFormGeometry reads them from the staged blob.
        dialCenter: () => rop5AssetsBoot.dial,
        // [p5-HA] GB: the field-view loader. The staged slm records are on disk
        // (`blobs/slm.png/1_<slot>.bin`, the slm index is identity 0..197 — FB
        // §5); the play loop requests one on a field/map load (op75
        // `SetLoadNextMap`) and P5-GB's `createRoP5FieldView` parses it. A map
        // number with no staged /0<slot> record rejects the fetch and the loop
        // keeps NO field (a silent skip @0x192aac), never a crash. Absent from
        // the offline census/verifier, which pass no loader -> byte-identical.
        loadField: (map) => fetchBytes5(`blobs/slm.png/1_${map}.bin`),
        onSaveFailure: (sf) => publishRoP5SaveFailure(canvas, notify, sf),
      });
      canvas.dataset.rop5Play = `ready:${ROP5_PLAY_ENTRY_BLOCK}`;
      rop5StorageErrors.flushPending();
    } catch (error) {
      canvas.dataset.rop5Play = `refused:${refusalOf(error)}`;
    }
    // [p5-M] Reload proof: saved lanes (opts + Dg checkpoint) read back at
    // boot after IndexedDB preload; the SAVED BGM index arms the
    // `CheckAndPlayForFirstPlay` @0x10f363 resume (the first gesture sounds it).
    if (rop5Play) rop5RestoreSavedLanes(rop5Play, rop5Storage, canvas, refusalOf);
    // [p5-I] @font-face before the first paint (E-render.md §9): the staged
    // TTFs must be usable before any text draws. Missing/unusable fonts
    // publish a named refusal and the title continues (art has no text).
    await rop5LoadTitleFonts(canvas, refusalOf);

    // ---- milestone legs, each through its named seam (a missing half
    // refuses per leg, never past the shell) ----
    try {
      boot.enterIntro();
      canvas.dataset.rop5Form = String(ROP5_INTRO_FORM_ID);
      canvas.dataset.rop5FormState = 'open'; // [p5-I] Cancel close flips it.
    } catch (error) {
      canvas.dataset.rop5Form = `refused:${refusalOf(error)}`;
    }
    try {
      // [p5-I] The title BGM by its sheet id (sound id 1 = hc04d16.mp3,
      // G-audio-save.md §2). The element defers to the first gesture.
      boot.startTitleBgm(ROP5_TITLE_BGM_ID);
      syncRoP5BgmDataset(canvas, rop5Hosts.audio, null, rop5SoundCtrl.isMuted(), boot.suspendedOf?.());
    } catch (error) {
      canvas.dataset.rop5Bgm = `refused:${refusalOf(error)}`;
    }
    // [p5-I] Verdict publishes: fires/branches/sounds ride the dataset so a
    // tap is observable without reading canvas pixels.
    const rop5PublishVerdicts = (verdicts) => {
      for (const verdict of verdicts ?? []) {
        if (!verdict || verdict.status !== 'fire' || !verdict.result) continue;
        canvas.dataset.rop5Fire = `${verdict.handlerId}:${verdict.event?.touchType ?? '?'}`;
        try {
          if (typeof verdict.result.sound === 'number' && rop5Hosts.audio) {
            const played = rop5Hosts.audio.playUiSound(verdict.result.sound);
            canvas.dataset.rop5Sfx = `${played.id}:${played.file}`;
          }
        } catch (error) {
          canvas.dataset.rop5Sfx = `refused:${refusalOf(error)}`;
        }
        const branch = verdict.result.branch;
        if (branch && branch.kind === 'popup') {
          canvas.dataset.rop5Popup = `${branch.popup}:slot${branch.textSlot}`;
        }
        if (verdict.handlerId === 'OnKeypress/RightBottomBtn1'
          || verdict.handlerId === 'OnKeypress/RightBottomBtn2') {
          canvas.dataset.rop5NewGame = rop5BranchSummary(verdict.result.branch);
          // [p5-M] The New-Game network leg (`__Proc_NewGame` CODE 0x15a108,
          // req 0x1e): answered offline (PORT-PLAN §10) by firing the PROVEN
          // boot entry block (J-vm §2/§6) through the play loop; the paced
          // pump (already running since the title) drains it next step
          // (one session.tick per frame, M-play §1).
          if (branch && branch.kind === 'network' && branch.req === ROP5_PLAY_NEWGAME_REQ
            && rop5Play && rop5Play.phaseOf() === 'menu') {
            const fired = rop5Play.newGame();
            canvas.dataset.rop5NewGame = `network:0x1e:${fired.status}:${fired.entry}`;
            canvas.dataset.rop5PlayPhase = String(fired.status === 'fired' ? 'scene' : fired.status);
            rop5PumpStart(); // idempotent re-arm (no-op while running)
          }
        }
        if (verdict.result.closed === true) canvas.dataset.rop5FormState = 'closed';
      }
    };
    // [p5-M] Play publishes (dataset only; the headless case reads these —
    // pixel counts + the printed Korean text, never a screenshot).
    const rop5PlayPublish = (f) => {
      if (!f) return;
      canvas.dataset.rop5PlayPhase = String(f.phase);
      canvas.dataset.rop5PlayBlock = String(f.block ?? '');
      canvas.dataset.rop5PlayWaits = (f.waits ?? []).join(',');
      canvas.dataset.rop5PlayText = String(f.text ?? '').slice(0, 240);
      canvas.dataset.rop5PlayFrames = String(f.frames ?? 0);
      canvas.dataset.rop5PlayPaint = String(f.painted ?? 0);
      // [p5-FA] Route-tap chapter crossing. `startRoP5` drives the play loop via
      // `rop5Play.frame(...)` (touch path below + the rAF step); the loop drains
      // the P5-X router's `enter-game` leg (route node tap -> RunNewGame
      // @0x151899 -> __CloseForm selector 2 @0x1600fc) into `enterChapter` with
      // the proven head (ROP5_ROUTE_HEADS). So a real tap, not an internal
      // `enterChapter`, advances the episode. Surface which: `cross:<node>` after
      // a tap crossed, `pending:<via>` when the tap reached the crossing but the
      // selected-node id is the (P5-FC) route-selection handoff, else clear it.
      if (f.route) canvas.dataset.rop5PlayRoute = String(f.route).slice(0, 80);
      // [p5-GA] FC H-FC1/H-FC2: surface the game-over and the QTE so the
      // headless case can assert the mount without a screenshot. The give-up
      // answer rides the router's `gameover` frame + the drained verb; the QTE
      // runner record is sceneView's `liveRunner.qte` (`roP5QteSurface` merge).
      canvas.dataset.rop5PlayGameOver = (f.screens ?? []).includes('gameover') ? 'mounted' : 'none';
      if (f.runner?.qte) {
        const q = f.runner.qte;
        canvas.dataset.rop5PlayQte = `${q.kind ?? '-'}:${q.phase ?? '-'}:${q.feedback ?? '-'}`
          + `:gauge=${q.gaugeFrac == null ? '-' : q.gaugeFrac.toFixed(2)}:t=${q.timeLeftFrac == null ? '-' : q.timeLeftFrac.toFixed(2)}`
          + (q.refusals?.length ? `:refused=${q.refusals[0].split(' ')[0]}` : '');
      } else delete canvas.dataset.rop5PlayQte;
      if (f.runner?.dial) {
        const d = f.runner.dial;
        canvas.dataset.rop5PlayDial = `${d.phase ?? '-'}:n=${d.currentNumber ?? '-'}:entered=${d.index ?? '-'}/${d.count ?? '-'}`;
      } else delete canvas.dataset.rop5PlayDial;
      if (f.refusal) canvas.dataset.rop5PlayRefusal = String(f.refusal).slice(0, 300);
      else delete canvas.dataset.rop5PlayRefusal;
      // [p5-S08] P5-C11: surface any save failure to the player (dataset + shell notice).
      const sf = f.saveFailure ?? f.lastSaveFailure ?? null;
      if (sf) {
        const keys = Array.isArray(sf.keys) && sf.keys.length ? sf.keys.join(',') : '-';
        const reason = String(sf.reason ?? 'save-failed').slice(0, 120);
        canvas.dataset.rop5PlaySaveFailure = `${sf.via ?? 'save'}:${sf.saveType ?? 'null'}:${keys}:${reason}`;
        if (typeof notify === 'function') notify(`회색도시 — 저장 실패 (${reason})`);
        if (typeof rop5Play !== 'undefined' && rop5Play && typeof rop5Play.consumeSaveFailure === 'function') {
          rop5Play.consumeSaveFailure();
        }
      }
    };
    const rop5PublishPlayFrame = (f) => {
      rop5PlayPublish(f);
      syncRoP5BgmDataset(canvas, rop5Hosts.audio, null, rop5SoundCtrl.isMuted(), boot.suspendedOf?.());
    };
    const rop5PlayActive = () => Boolean(rop5Play)
      && ['scene', 'done', 'refused'].includes(rop5Play.phaseOf());
    // [p5-A01] (C73) The single simulation owner (onDrawFrame dex
    // 0x41200): one rAF pump for the title AND the play phase, throttled by
    // the APK minimum-spacing rule (paceFrame dex 0x414fc: const-wide/32
    // #33000000, first step unpaced, the wait skipped past the deadline).
    // DOM input only enqueues (enqueueTouch dex 0x40fa4 queueEvents; the
    // lambda never steps); the pump drains once per paced step, so 12 moves
    // in one task advance one frame, and 60/120 Hz displays run the guest
    // at the same ~30.3 fps as the phone. setRenderMode(1) in <init> dex
    // 0x40dd4 is RENDERMODE_CONTINUOUSLY, hence the always-on pump (hide
    // stops it; show restarts it with a reset anchor).
    const ROP5_FRAME_MIN_MS = 33;
    let rop5PumpRaf = 0;
    let rop5PumpLastTs = 0; // the lastFrame anchor (0 = next step unpaced)
    let rop5Hidden = false; // the pauseRequested flag ([p5-A01] C74 owns it)
    // One clock for the gate: rAF timestamps share performance.now's epoch.
    const rop5NowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now() : Date.now());
    const rop5PumpStep = (ts) => {
      rop5PumpRaf = 0;
      if (!gate.isCurrent(token) || rop5Hidden) return; // stopped; show restarts
      const now = Number.isFinite(ts) ? ts : rop5NowMs();
      if (rop5PumpLastTs !== 0 && now - rop5PumpLastTs < ROP5_FRAME_MIN_MS) {
        rop5PumpStart(); // deadline unreached: reschedule without stepping
        return;
      }
      // [mfix] (sonnet A-01) deadline advance: paceFrame anchors lastFrame
      // to the POST-PARK time (≈ the deadline, dex 0x414fc rel 001c iput
      // after the 0015 park), not to the wake instant. Anchoring to the rAF
      // instant quantizes the cadence to the vsync grid (25 fps on 75/100
      // Hz); the advance stays phase-locked at ~30.3 Hz on any refresh. A
      // stall re-anchors without bursting: still one step per callback,
      // like one NativeBridge.frame per onDrawFrame.
      if (rop5PumpLastTs === 0) rop5PumpLastTs = now;
      else if (now - rop5PumpLastTs >= 2 * ROP5_FRAME_MIN_MS) rop5PumpLastTs = now;
      else rop5PumpLastTs += ROP5_FRAME_MIN_MS;
      rop5FrameOnce();
      rop5PumpStart();
    };
    const rop5PumpStart = () => {
      if (!rop5PumpRaf && !rop5Hidden && gate.isCurrent(token)) rop5PumpRaf = requestAnimationFrame(rop5PumpStep);
    };
    const rop5FrameOnce = () => {
      try {
        // [p5-M] Play phase: the queued touches drain through the play loop
        // (the engine's talk/choice panels release verbs, M-play §3); the
        // scene composer paints, the form host stays mounted for the UI.
        if (rop5PlayActive()) {
          if (boot.suspendedOf()) {
            // [mfix] (muse A-01b) never consume the queue while suspended:
            // the held step publishes without draining (native: no frame
            // runs while paused, prepareFrame dex 0x405ec; queued input
            // drains on resume).
            const held = rop5Play.frame([]);
            rop5PublishPlayFrame(held);
            canvas.dataset.rop5Tick = `${boot.inputQueue.length}:held:${held.phase ?? ''}`;
            return held;
          }
          const records = boot.inputQueue.splice(0, boot.inputQueue.length);
          const f = rop5Play.frame(records);
          rop5PublishPlayFrame(f);
          canvas.dataset.rop5Tick = `${records.length}:play:${f.pump}`;
          if (rop5Play.takeEnterIntro?.()) rop5ReturnToIntroForm(boot, canvas);
          return f;
        }
        const frame = boot.tick();
        rop5PublishVerdicts(frame.verdicts); // [p5-I]
        syncRoP5BgmDataset(canvas, rop5Hosts.audio, null, rop5SoundCtrl.isMuted(), boot.suspendedOf?.());
        if (frame.suspended) {
          canvas.dataset.rop5Paint = 'suspended';
          return frame;
        }
        const painted = boot.paintFrame();
        canvas.dataset.rop5Paint = painted.painted === true ? 'painted' : 'structure-only';
        canvas.dataset.rop5Tick = `${frame.dispatched}/${frame.scriptTick}`;
        return { frame, painted };
      } catch (error) {
        canvas.dataset.rop5Paint = `refused:${refusalOf(error)}`;
        return { refusal: refusalOf(error) };
      }
    };
    rop5FrameOnce(); // the unpaced first step (lastFrame == 0 arm)
    rop5PumpLastTs = rop5NowMs(); // ...so the pump gates from THIS step on
    rop5PumpStart(); // [p5-A01] (C73) the single owner runs from the title on
    notify('회색도시 — 타이틀');
    paint('회색도시 — 타이틀', [
      { key: 'surface', value: canvas.dataset.rop5Surface },
      { key: 'census', value: canvas.dataset.rop5Census ?? 'none' },
      { key: 'form', value: canvas.dataset.rop5Form ?? 'none' },
      { key: 'bgm', value: canvas.dataset.rop5Bgm ?? 'none' },
      { key: 'paint', value: canvas.dataset.rop5Paint ?? 'none' },
    ]);

    // ---- input: pointer events -> TouchPress/Moved/Release in canvas
    // pixels scaled from the live rect against the LIVE mounted halves
    // (the flSetup read, never a baked literal); Escape/keys -> KeyPress.
    // The browser->native keycode map is UNKNOWN_KEY_TABLE (PORT-PLAN §15):
    // keyCode travels through unchanged for P5-F to pin, wire = code+0x20
    // per HandleKeyPress CODE 0x100fe4. ----
    let rop5Touches = 0;
    let rop5Keys = 0;
    const rop5CanvasPx = (event) => rop5ProjectCanvasPx(canvas, designSurface, event);
    const rop5UnlockAudio = () => {
      if (!gate.isCurrent(token)) return;
      // [p5-I] Autoplay lock: the first input flushes the deferred title BGM
      // (engine CheckAndPlayForFirstPlay @0x10f363). Never breaks input.
      rop5FlushFirstAudio(rop5Hosts.audio);
      syncRoP5BgmDataset(canvas, rop5Hosts.audio, null, rop5SoundCtrl.isMuted(), boot.suspendedOf?.());
    };
    const rop5AfterInput = () => {
      if (!gate.isCurrent(token)) return;
      rop5UnlockAudio();
      // [p5-A01] (C73) No stepping here: DOM input only enqueues (enqueueTouch
      // dex 0x40fa4); the paced pump drains once per step. Labels repaint only
      // on release/cancel/key so #rop5-shell never shifts canvas layout mid-tap.
      // [p5-M] the status label follows the play state
      paint(rop5PlayActive() ? '회색도시 — 플레이' : '회색도시 — 타이틀', [
        { key: 'surface', value: canvas.dataset.rop5Surface },
        { key: 'census', value: canvas.dataset.rop5Census ?? 'none' },
        { key: 'form', value: canvas.dataset.rop5Form ?? 'none' },
        { key: 'bgm', value: canvas.dataset.rop5Bgm ?? 'none' },
        { key: 'paint', value: canvas.dataset.rop5Paint ?? 'none' },
        { key: 'touch', value: canvas.dataset.rop5Touch ?? '0' },
        { key: 'key', value: canvas.dataset.rop5Key ?? '0' },
        { key: 'fire', value: canvas.dataset.rop5Fire ?? 'none' }, // [p5-I]
        { key: 'sfx', value: canvas.dataset.rop5Sfx ?? 'none' }, // [p5-I]
        { key: 'newgame', value: canvas.dataset.rop5NewGame ?? 'none' }, // [p5-I]
        // [p5-M] Play lines: phase/block/text ride the shell for humans.
        ...(rop5PlayActive() ? [
          { key: 'play', value: `${canvas.dataset.rop5PlayPhase ?? 'none'}/${canvas.dataset.rop5PlayBlock ?? ''}` },
          { key: 'text', value: canvas.dataset.rop5PlayText ?? '' },
        ] : []),
        ...(canvas.dataset.rop5PlaySaveFailure ? [
          { key: 'save-error', value: canvas.dataset.rop5PlaySaveFailure },
        ] : []),
      ]);
    };
    // [p5-A01] (C80/C74) the in-flight primary contact (the
    // activeTouches analog, single-contact): set on press, refreshed on
    // move, consumed by the cancel/hide release at this LAST tracked point.
    let rop5PressPoint = null;
    const onRoP5CanvasPress = (event) => {
      if (!gate.isCurrent(token) || !boot) return;
      if (rop5Hidden) return; // [p5-A01] (C74) hidden input is dropped, never queued
      if (event.isPrimary === false) return;
      if (event.button !== undefined && event.button !== 0) return;
      // [p5-A01] (C80) capture so the terminal up/cancel routes here even
      // when the pointer slides off the canvas.
      try { if (Number.isInteger(event.pointerId)) canvas.setPointerCapture(event.pointerId); } catch { /* a synthetic event has no capture */ }
      const { x, y } = rop5CanvasPx(event);
      try {
        const record = boot.touchPress(x, y);
        rop5Touches += 1;
        canvas.dataset.rop5Touch = `${rop5Touches}:${record.seq}`;
        rop5PressPoint = { x, y }; // tracked for the cancel/hide release
      } catch (error) {
        canvas.dataset.rop5TouchError = refusalOf(error);
      }
      rop5UnlockAudio();
    };
    const onRoP5CanvasMove = (event) => {
      if (!gate.isCurrent(token) || !boot) return;
      if (rop5Hidden) return; // [p5-A01] (C74) hidden input is dropped, never queued
      if (event.isPrimary === false) return;
      if (event.buttons !== undefined && event.buttons !== 1) return;
      const { x, y } = rop5CanvasPx(event);
      try {
        const record = boot.touchMoved(x, y);
        rop5Touches += 1;
        canvas.dataset.rop5Touch = `${rop5Touches}:${record.seq}`;
        if (rop5PressPoint) rop5PressPoint = { x, y };
      } catch (error) {
        canvas.dataset.rop5TouchError = refusalOf(error);
      }
      rop5UnlockAudio();
    };
    const onRoP5CanvasRelease = (event) => {
      if (!gate.isCurrent(token) || !boot) return;
      if (rop5Hidden) return; // [p5-A01] (C74) hidden input is dropped, never queued
      if (event.isPrimary === false) return;
      const { x, y } = rop5CanvasPx(event);
      rop5PressPoint = null; // the physical contact ended, queued or not
      try {
        const record = boot.touchRelease(x, y);
        rop5Touches += 1;
        canvas.dataset.rop5Touch = `${rop5Touches}:${record.seq}`;
      } catch (error) {
        canvas.dataset.rop5TouchError = refusalOf(error);
      }
      rop5AfterInput();
    };
    // [p5-A01] (C80) the terminal-event arm (onTouchEvent ACTION_CANCEL dex
    // 0x40b8c rel 008d-0093 -> cancelActiveTouches dex 0x40e70): a lost
    // release would latch the title capture for the next tap, so the
    // cancel releases at the LAST tracked point. After a normal up the
    // tracking is already clear, so the trailing lostpointercapture — and
    // any untracked cancel — stays silent. Steps nothing (enqueue only).
    const onRoP5CanvasCancel = (event) => {
      if (!gate.isCurrent(token) || !boot) return;
      if (rop5Hidden) return;
      if (event.isPrimary === false) return;
      if (!rop5PressPoint) return;
      rop5PressPoint = null;
      try {
        const record = boot.touchCancel();
        rop5Touches += 1;
        canvas.dataset.rop5Touch = `${rop5Touches}:${record.seq}`;
      } catch (error) {
        canvas.dataset.rop5TouchError = refusalOf(error);
      }
      rop5AfterInput();
    };
    const rop5ExitToSelector = () => {
      canvas.dataset.rop5Exit = '1';
      if (rop5PumpRaf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop5PumpRaf);
        rop5PumpRaf = 0;
      }
      try {
        boot.suspend();
      } catch { /* expected: audio/boot teardown is best-effort during exit */ }
      rop5CleanAudioDom();
      try {
        void rop5Storage.flush().catch(() => {});
      } catch { /* expected: storage flush is best-effort during exit */ }
      navigateToPackSelector();
    };
    const onRoP5Key = (event) => {
      if (!gate.isCurrent(token) || !boot) return;
      if (rop5Hidden) return; // [p5-A01] (C74) hidden input is dropped, never queued
      if (event.repeat) return;
      const escapeAction = handleRoP5EscapeKey({
        event,
        isHidden: rop5Hidden,
        isSuspended: Boolean(boot.suspendedOf?.()),
        isPlayActive: rop5PlayActive(),
        hasRouterStack: Boolean(rop5Router?.stackOf?.().length > 0),
        popupState: canvas.dataset.rop5Popup ?? 'none',
        formId: boot.formIdOf?.(),
        formState: canvas.dataset.rop5FormState ?? 'none',
        onDismissPopup: () => { canvas.dataset.rop5Popup = 'none'; },
        onExit: rop5ExitToSelector,
      });
      if (escapeAction !== 'none') return;
      const code = Number(event.keyCode ?? 0);
      try {
        const record = boot.keyPress(code);
        rop5Keys += 1;
        canvas.dataset.rop5Key = `${rop5Keys}:${record.seq}`;
      } catch (error) {
        canvas.dataset.rop5KeyError = refusalOf(error);
      }
      rop5AfterInput();
    };
    canvas.addEventListener('pointerdown', onRoP5CanvasPress, listenerOpts);
    canvas.addEventListener('pointermove', onRoP5CanvasMove, listenerOpts);
    canvas.addEventListener('pointerup', onRoP5CanvasRelease, listenerOpts);
    canvas.addEventListener('pointercancel', onRoP5CanvasCancel, listenerOpts); // [p5-A01] (C80)
    canvas.addEventListener('lostpointercapture', onRoP5CanvasCancel, listenerOpts); // [p5-A01] (C80)
    try { document.addEventListener('keydown', onRoP5Key, listenerOpts); } catch { /* non-DOM harness */ }
    const rop5RepaintCurrent = () => {
      if (rop5PlayActive()) {
        if (typeof rop5Play.paintFrame === 'function') rop5PublishPlayFrame(rop5Play.paintFrame());
        else rop5PublishPlayFrame(rop5Play.frame([]));
        return;
      }
      if (boot.suspendedOf?.()) return;
      const painted = boot.paintFrame();
      canvas.dataset.rop5Paint = painted.painted === true ? 'painted' : 'structure-only';
    };
    const rop5OnResize = () => {
      if (!gate.isCurrent(token)) return;
      onRoP5CanvasCancel({ isPrimary: true });
      syncRoP5InspectLayout(canvas, shell);
      const sized = syncRoP5CanvasBackingSize(canvas);
      if (sized.changed && !rop5Hidden) {
        try { rop5RepaintCurrent(); } catch (error) { canvas.dataset.rop5Paint = `refused:${refusalOf(error)}`; }
      }
    };
    syncRoP5InspectLayout(canvas, shell);
    if (syncRoP5CanvasBackingSize(canvas).changed && !rop5Hidden) rop5RepaintCurrent();
    // Browser-adaptive layout discipline: flush active contact, update backing size, inspect layout, and repaint.
    const rop5LayoutObserver = observeHostLayout(canvas, rop5OnResize, { signal: sessionAbort?.signal });

    // [p5-A01] (C74) the pack-5 lifecycle owner (MainActivity.onPause dex
    // 0x41c10 -> pauseGuest dex 0x4154c; onResume dex 0x41c44 ->
    // resumeGuest; GuestLifecycle.prepareFrame dex 0x405ec gates every
    // step while paused). Idempotent on the rop5Hidden transition: one app
    // switch can emit blur + visibilitychange + pagehide together. Hide
    // suspends the guest (the audio elements pause through the forwards),
    // releases the in-flight contact at its last tracked point (the
    // cancelActiveTouches analog; the release drains on the first resumed
    // step), and stops the pump. Show resets the pace anchor
    // (resumeNativeGuest dex 0x415bc lastFrame = 0: the next step runs
    // unpaced), resumes `boot` + `rop5Play`, and restarts the pump (pausing
    // choice/script deadlines while hidden rather than advancing wall time).
    function rop5OnAppHide() {
      if (!gate.isCurrent(token) || rop5Hidden) return;
      rop5Hidden = true;
      if (rop5PumpRaf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop5PumpRaf);
        rop5PumpRaf = 0;
      }
      canvas.dataset.rop5Hidden = '1';
      try { rop5Storage.flush().catch(() => {}); } catch { /* best-effort IDB flush on hide */ }
      try { boot.suspend(); } catch (error) { canvas.dataset.rop5SuspendError = refusalOf(error); }
      try { rop5Play?.suspend?.(); } catch (error) { canvas.dataset.rop5SuspendError = refusalOf(error); }
      syncRoP5BgmDataset(canvas, rop5Hosts.audio, null, rop5SoundCtrl.isMuted(), true);
      if (rop5PressPoint) {
        rop5PressPoint = null;
        try {
          const record = boot.touchCancel();
          rop5Touches += 1;
          canvas.dataset.rop5Touch = `${rop5Touches}:${record.seq}`;
        } catch (error) {
          canvas.dataset.rop5TouchError = refusalOf(error);
        }
      }
      // The pump step sees rop5Hidden and stops rescheduling: nothing
      // advances while hidden, and the queue cannot grow (inputs drop).
    }
    function rop5OnAppShow() {
      if (!gate.isCurrent(token) || !rop5Hidden) return;
      // [mfix] (sonnet A-03) a stray focus/pageshow in a hidden tab must
      // not resume: native onResume runs only once the activity is visible.
      if (typeof document !== 'undefined' && document.hidden) return;
      rop5Hidden = false;
      rop5PumpLastTs = 0;
      canvas.dataset.rop5Hidden = '0';
      try { boot.resume(); } catch (error) { canvas.dataset.rop5SuspendError = refusalOf(error); }
      try { rop5Play?.resume?.(); } catch (error) { canvas.dataset.rop5SuspendError = refusalOf(error); }
      syncRoP5BgmDataset(canvas, rop5Hosts.audio, null, rop5SoundCtrl.isMuted(), boot.suspendedOf?.());
      rop5PumpStart();
    }
    const rop5VisibilityRoute = () => {
      if (typeof document === 'undefined' || document.hidden) rop5OnAppHide();
      else rop5OnAppShow();
    };
    for (const [evt, fn] of [['visibilitychange', rop5VisibilityRoute], ['pagehide', rop5OnAppHide], ['pageshow', rop5OnAppShow]]) {
      try { document.addEventListener(evt, fn, listenerOpts); } catch { /* non-DOM harness */ }
    }
    try {
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('blur', () => {
          if (shouldSkipVisibleBlurForFocusLoss()) return;
          rop5OnAppHide();
        }, listenerOpts);
        window.addEventListener('focus', rop5OnAppShow, listenerOpts);
        window.addEventListener('pagehide', rop5OnAppHide, listenerOpts);
        window.addEventListener('pageshow', rop5OnAppShow, listenerOpts);
      }
    } catch { /* non-DOM harness */ }
    // [mfix] (sonnet A-02) a tab opened in the background starts suspended:
    // probe the initial visibility once the wiring exists (no-op when
    // visible — show returns early on the clear flag).
    rop5VisibilityRoute();

    // Publish the pack-5-owned shell handle (headless oracle + debugging;
    // taps/keys ride the SAME internal paths the canvas branches use:
    // enqueue only ([p5-A01] C73), dropped while hidden ([p5-A01] C74, null
    // back like a consumed MotionEvent). Drain via frame() or the pump.
    // [mfix] hidden rule for the oracles: input + state-transition legs
    // (tap/key/playTap/playSave/playRestore/playResume/playEnterBlock)
    // return null while hidden (their triggering input would be dropped
    // natively); the explicit step legs (frame/playFrame) stay callable
    // and answer the held publish — the observable proof nothing advances.
    shell._rop5Host = Object.freeze({
      status: () => boot.status(),
      frame: () => rop5FrameOnce(),
      tap: (x, y) => {
        if (rop5Hidden) return null;
        const record = boot.touchPress(x, y);
        rop5Touches += 1;
        canvas.dataset.rop5Touch = `${rop5Touches}:${record.seq}`;
        rop5PressPoint = { x, y };
        rop5AfterInput();
        return record;
      },
      key: (code) => {
        if (rop5Hidden) return null;
        const record = boot.keyPress(code);
        rop5Keys += 1;
        canvas.dataset.rop5Key = `${rop5Keys}:${record.seq}`;
        rop5AfterInput();
        return record;
      },
      boot: () => boot,
      onHide: rop5OnAppHide,
      onShow: rop5OnAppShow,
      onResize: rop5OnResize,
      // [p5-M] Play-loop oracle (headless case drives these through the
      // SAME internal paths the canvas listeners use).
      play: () => rop5Play,
      playStatus: () => (rop5Play ? rop5Play.status() : null),
      playFrame: (n = 1) => {
        const out = [];
        if (!rop5Play) throw new Error('rop5-play-unavailable');
        for (let i = 0; i < n; i += 1) {
          const step = rop5Play.frame([]);
          if (step?.saveFailure) rop5PublishPlayFrame(step);
          out.push(step);
        }
        rop5PublishPlayFrame(out[out.length - 1]);
        return out[out.length - 1];
      },
      playTap: (x, y) => {
        if (rop5Hidden) return null; // [mfix] (muse A-01d) input dropped while hidden
        if (!rop5Play) throw new Error('rop5-play-unavailable');
        const press = rop5Play.handleTouch({ seq: 1e9, kind: 'touch', phase: 'press', x, y });
        const release = rop5Play.handleTouch({ seq: 1e9 + 1, kind: 'touch', phase: 'release', x, y });
        rop5PublishPlayFrame(rop5Play.frame([]));
        return { press, release };
      },
      playSave: (chapter) => {
        if (rop5Hidden) return null; // [mfix] (muse A-01d) no state jump while hidden
        if (!rop5Play) throw new Error('rop5-play-unavailable');
        rop5Play.setChapter(chapter);
        return rop5Play.doSave({ via: 'shell' });
      },
      playRestore: (chapters) => {
        if (rop5Hidden) return null; // [mfix] (muse A-01d) no state jump while hidden
        if (!rop5Play) throw new Error('rop5-play-unavailable');
        return rop5Play.restoreSave(chapters);
      },
      // [p5-Y] In-chapter position oracle (headless reload leg): read the
      // port's own `roomofprey5.pos` checkpoint and re-enter its scene head
      // through the same startBlock/FireScript mirror (0x10a295) the New Game
      // and enterChapter legs use. A refusal comes back NAMED (never throws):
      // absent lane, unproven block, or saved scvars the VM cannot re-seed.
      playPosition: () => (rop5Play ? rop5Play.positionOf() : null),
      playResume: () => {
        if (rop5Hidden) return null; // [mfix] (muse A-01d) no state jump while hidden
        if (!rop5Play) throw new Error('rop5-play-unavailable');
        const r = rop5Play.resumePosition();
        if (r.resumed) {
          canvas.dataset.rop5PlayPhase = 'scene';
          rop5PublishPlayFrame(rop5Play.frame([]));
          rop5PumpStart(); // idempotent re-arm (no-op while running)
        }
        return r;
      },
      // [p5-Q] Chapter transition oracle: enter a LATER episode's proven scene
      // block through the same `startBlock` FireScript mirror (0x10a295) the New
      // Game leg uses, and read back the route progress the op83 chapter-clear
      // wrote. The block id is a data-proven scene (Q-progress §1b/§2), never a
      // boot.js-invented constant.
      playEnterBlock: (id) => {
        if (rop5Hidden) return null; // [mfix] (muse A-01d) no state jump while hidden
        if (!rop5Play) throw new Error('rop5-play-unavailable');
        const fired = rop5Play.startBlock(id);
        rop5PublishPlayFrame(rop5Play.frame([]));
        return fired;
      },
      playCleared: () => (rop5Play ? rop5Play.clearedChaptersOf() : []),
      // [p5-AA] X-H2: the form router leg (enter/leave/rows/log for the
      // headless lane; the play loop feeds it the canvas touches while one
      // of its frames is up).
      router: () => rop5Router,
      storageStatus: () => rop5Storage.status(),
      storageFlush: () => rop5Storage.flush(),
      dispose: () => {
        if (rop5PumpRaf) {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop5PumpRaf);
          rop5PumpRaf = 0;
        }
        try { rop5LayoutObserver?.disconnect?.(); } catch { /* best-effort */ }
        try { sessionAbort?.abort(); } catch { /* abort best-effort */ }
        try { rop5Storage?.close?.(); } catch { /* storage close */ }
        try { rop5ClearStorageNotice(); } catch { /* non-DOM harness */ }
        try { rop5Play?.dispose?.(); } catch { /* play dispose */ }
        try { rop5TitleBuilt?.dispose?.(); } catch { /* title dispose */ }
        try { rop5Assets?.clear?.(); } catch { /* asset cache clear */ }
        rop5CleanAudioDom();
        releaseRoP5PatchPolicy(rop5PatchCtx);
      },
    });
    // [p5-AA] X-H2: the router also gets the shell handle the handoff names.
    if (rop5Router) shell._rop5Router = rop5Router;
    return shell._rop5Host;
  } catch (error) {
    abortRoP5Start();
    reportError(error, token);
    return null;
  }
}

export async function bootPack5(options = {}) {
  const host = options.shell ?? createHostShell({
    pack: ROP5_DESCRIPTOR,
    search: options.search ?? (typeof location !== 'undefined' ? location.search : ''),
  });
  if (host && options) ROP5_BOOT_OPTIONS.set(host, options);
  return startRoP5(host);
}

export const ROP5_PLUGIN = createPackPlugin({
  descriptor: ROP5_DESCRIPTOR,
  create(ports, options = {}) {
    let hostHandle = null;
    let disposed = false;
    return {
      async boot() {
        if (disposed) return;
        const handle = await bootPack5(options);
        if (disposed) {
          try { handle?.dispose?.(); } catch { /* expected: late boot handle cleanup on dispose is best-effort */ }
          return;
        }
        hostHandle = handle;
      },
      step() {
        if (!disposed && hostHandle?.frame) hostHandle.frame();
      },
      paint() {},
      handleInput(event) {
        if (disposed || !hostHandle || !event) return;
        if (event.kind === 'tap') hostHandle.tap?.(event.x, event.y);
        else if (event.kind === 'key') hostHandle.key?.(event.code);
      },
      onLifecycle(kind) {
        if (disposed || !hostHandle) return;
        if (kind === 'hidden' || kind === 'pagehide') {
          if (typeof hostHandle.onHide === 'function') hostHandle.onHide();
          else hostHandle.boot?.()?.suspend?.();
        } else if (kind === 'visible') {
          if (typeof hostHandle.onShow === 'function') hostHandle.onShow();
          else hostHandle.boot?.()?.resume?.();
        } else if (kind === 'resize') {
          hostHandle.onResize?.();
        }
      },
      getSnapshot() {
        return hostHandle?.status?.() ?? { pack: ROP5_DESCRIPTOR.id, state: disposed ? 'disposed' : 'idle', ports: Boolean(ports) };
      },
      dispose() {
        disposed = true;
        try { hostHandle?.dispose?.(); } catch { /* best-effort */ }
        hostHandle = null;
      },
    };
  },
});

export default ROP5_PLUGIN;

/**
 * Handle Escape on Pack 5: dismiss a title popup within Pack 5, or exit cleanly
 * back to the pack selector when idle on the top-level Title screen.
 *
 * @param {object} ctx
 * @returns {'none' | 'popup-dismissed' | 'exit'}
 */
export function handleRoP5EscapeKey(ctx) {
  const {
    event,
    isHidden,
    isSuspended,
    isPlayActive,
    hasRouterStack,
    popupState,
    formId,
    formState,
    onDismissPopup,
    onExit,
  } = ctx ?? {};
  if (!isPlainEscapeKey(event)) return 'none';
  if (isHidden || isSuspended || isPlayActive || hasRouterStack) return 'none';
  if (popupState && popupState !== 'none') {
    event.preventDefault?.();
    onDismissPopup?.();
    return 'popup-dismissed';
  }
  if (formId !== ROP5_INTRO_FORM_ID || formState === 'closed') return 'none';
  event.preventDefault?.();
  onExit?.();
  return 'exit';
}
