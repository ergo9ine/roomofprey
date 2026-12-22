/** RoP6 (회색도시 2) TOUCH EXECUTOR: plays an action-DSL (v1) plan through the
 *  PRODUCTION touch path of the browser page and checks that the game follows.
 *
 *  Owner: P6-TX (record `.analysis/rop6/audit/TX1-touch-executor.md`).
 *
 *  WHAT IT IS
 *    const T = createToucher(page, { base, phone: true });      // or { desktop: true }
 *    await T.bootFromSave(saveString);                          // or bootFromMenuRow(n) / bootFromBlock(n)
 *    const r = await T.run(plan);                               // r.ok === true, or a divergence report
 *    await T.drain();                                           // the generic PP drainFrontier
 *
 *  THE RULES IT OBEYS
 *    - run() speaks to the game ONLY through canvas pointer input (touchscreen
 *      taps, CDP touch drags; mouse taps/drags on the desktop profile). It never
 *      calls an inspect verb or a shell object, and never resolves a verdict: a
 *      QTE / minigame is won by the gestures a player makes.
 *    - It READS the page oracle (canvas dataset: rop6Block, rop6Waits, rop6Text,
 *      rop6Popup, rop6Verdict, rop6Fire, rop6Cross, rop6FieldHits, rop6FieldCam,
 *      rop6HudHits, rop6InvenHits, rop6Minigame*, ...) and compares it with the
 *      step's `expect`: `block`/`map`/`waits`/`cam`/`verdict` right after every step,
 *      `fired` against the step's OWN fires, and `item` (the hands, read through the
 *      inventory, which opens only at a quiet frontier) DEFERRED: a claimed CHANGE at
 *      the next quiet frontier (one a different claim replaces first fails the run),
 *      the LAST declared claim, change or repeat, once more at the plan end; a repeat
 *      mid-plan is not re-read (see run()). On a mismatch it STOPS and returns
 *      { ok:false, step, expected, got, oracle }: it never taps blindly past a
 *      divergence. It WRITES NOTHING into the page: no dataset key, no page
 *      global. "This tap fired X" vs "an earlier tap's X" is told by a passive
 *      MutationObserver that counts the page's writes of `data-rop6-fire`; the
 *      counter lives in an object reachable only through this module's JSHandle.
 *      The timing-QTE moment poll keeps its state in its own closure (the timing QTE is judged at the
 *      touch-DOWN since TQ: the finger taps at the window-entry edge and the page's own record of that
 *      down, rop6TqPress, says what was judged).
 *    - Harness-only legs are the BOOT helpers (save transplant, staged block,
 *      console `clear all`): they are labelled as such; every tap after them is
 *      a real gesture.
 *    - Target points come from the page's own published rects (rop6FieldHits,
 *      field-space, minus the live camera) and, for occlusion, from the game's
 *      own hit-test MODULE run offline over the shipped record bytes
 *      (src/render/rop6/field.js + sprite.js, the same functions the page calls):
 *      no page-side resolver, no shell object.
 *    - Two plan dialects. A bare steps array or a plan without `dsl` is DSL v1 (LENIENT: the
 *      executor drains text / popups / choices between steps, so a plan needs no `advance`).
 *      A plan carrying `dsl` (the solver's v1.1, scripts/rop6-solve.mjs) is STRICT: nothing
 *      advances text for the plan, each `advance` answers exactly one tap wait. In BOTH, a
 *      foreign script answering a tap stops the run, and every `expect` is checked as above
 *      (after every step; `item` deferred). A poke or a hands read never strikes a point a field object owns while
 *      it could fire it (map 6's top-strip trigger): it stops by name instead.
 *    - Two page behaviours it compensates for by itself (both recorded as findings in TX1):
 *      a field's eventable sprite sets are fetched by the FIRST frontier tap, which resolves
 *      against the trigger rects beneath them (F8: a safe poke first, and a twin uid that runs
 *      the same script counts as the hit). F6 (a release QTE resolved inside a gesture replay left
 *      its held point behind, so the next release QTE filled itself) is RETIRED by QX (H-TQ1: every
 *      lift clears `held`); the detector stays and every mark it records is MARKED in res.f6 / the
 *      step log as a regression.
 *    - QTE wins certify what the PORT accepts. Timing is device-true since TQ (judged at the
 *      down); release (the still finger inside the published circle, per-tick IsTouchPressed polling)
 *      and slide (the published checkpoint nodes traced in key order) are device-true since QX
 *      ([p6-INT5] H-QX-TXF; the TX1 F9/F10 replay-model gap is closed); tab/tabRush are
 *      device-true since TXF4 (the published CURRENT ring's centre pressed by real touch).
 *
 *  Design space: every coordinate below is DESIGN px (1280x768); the page maps
 *  client px -> design px as floor(css * 1280 / cssWidth) ([FGR] DP PH-15: the CSS rect, was canvas.width).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dismissEntryGuide } from './rop6-entry-guide.mjs';

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(LIB_DIR, '..', '..', '..');
export const ASSETS6 = path.join(ROOT, 'public', 'assets6');
export const DESIGN = Object.freeze({ w: 1280, h: 768 });

export const MOBILE_CONTEXT_OPTIONS = Object.freeze({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
});
export const LANDSCAPE_CONTEXT_OPTIONS = Object.freeze({
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
});
export const DESKTOP_CONTEXT_OPTIONS = Object.freeze({ viewport: { width: 1280, height: 800 } });

/** [TXF] The guest ticks at its own fixed 30 fps since TK (src/game/rop6/stepper.js; it used to tick once per 60 Hz rAF):
 *  every frame-counted gap (op120 delays, fades, the gaps between script continuations, the frontier's 30-tick idle gate)
 *  takes up to 2x the wall time it did. The QUIET windows below cover N guest frames, so they scale by this one knob (PP's
 *  TK_SLOW, tests/headless/rop6-pp-cases.mjs), or a gap between two continuations reads as a quiet frontier. Gestures are
 *  timed off the page (rAF polls on the published state), never baked in ms. */
export const TK_SLOW = 2;

/** Route staged Pack 6 assets for tests that opt in. The QA and dev servers already serve /assets6/ directly. */
export async function installAssets6Shim(page) {
  await page.route(
    (url) => url.pathname.startsWith('/assets6/'),
    async (route) => {
      const rel = decodeURIComponent(route.request().url().split('/assets6/')[1] ?? '');
      if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
      const full = path.join(ASSETS6, rel);
      if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
      let body;
      try {
        body = fs.readFileSync(full);
      } catch {
        return route.continue();
      }
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', body });
    },
  );
}

// ---------------------------------------------------------------------------
// Pure oracle readers (no page access; unit-testable)
// ---------------------------------------------------------------------------

/** `name:x,y,w,h;...` -> [{name,x,y,w,h}] (the published hit-list shape). */
export const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

export const hitCenter = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });

/** Open Form 28 through its published overview twin. No row is live while
 *  the list is sliding (modes 2/3), even where a Start sprite is visible. */
export async function openEpisodeList(page, tap, index = 0) {
  const opts = { timeout: 20000 };
  await page.waitForFunction((p) => {
    const d = document.getElementById('game')?.dataset;
    return d?.rop6State === 'episode' && d.rop6EpisodeTrans === 'idle' &&
      ((d.rop6EpisodeMode === '0' && d.rop6EpisodeHits.includes('down' + p + ':')) ||
       (d.rop6EpisodeMode === '1' && d.rop6EpisodePage === String(p)));
  }, index, opts);
  const d = await page.locator('#game').evaluate((c) => ({ ...c.dataset }));
  if (d.rop6EpisodeMode === '0') {
    const h = parseHits(d.rop6EpisodeHits).find((t) => t.name === 'down' + index);
    const { x, y } = hitCenter(h);
    await tap(x, y);
  }
  await page.waitForFunction((p) => {
    const ds = document.getElementById('game')?.dataset;
    return ds?.rop6State === 'episode' && ds.rop6EpisodeMode === '1' &&
      ds.rop6EpisodeListY === '0' && ds.rop6EpisodePage === String(p) &&
      ds.rop6EpisodeHits.includes('tab' + p + ':');
  }, index, opts);
}

/** Seed episode 0 cleared on the boot gameSwitch before any title tap.
 *  The carry sets episode_cleared with entry 0 set and the rest zero so the
 *  offline lobby status reports mistCount > 0 and the hub shows the theater
 *  twin. Call this after boot settles on the title and before the title tap.
 *  @param {import('playwright-core').Page} page
 *  @returns {Promise<void>}
 */
export async function seedOfflineClearedEpisode(page) {
  await page.evaluate(() => {
    const gs = document.getElementById('rop6-shell')?._rop6Host?.boot?.gameSwitch;
    if (gs) {
      const cleared64 = [1, ...new Array(63).fill(0)].join(',');
      gs.netServer = `MODERNCITY_OFFLINE_STATE_V1\nepisode_cleared=${cleared64}\n`;
    }
  });
}

/** [FGR] F-FGR7: the tap point on the VISIBLE part of a twin. A player taps the part of a
 *  button they can see; when sibling twins overlap the target, its center may sit inside a
 *  sibling and the press lands on the sibling instead (run-4 step 1059: _sgPassBut0's center
 *  (430,539) sat inside _sgPassBut1, arming char 17 instead of char 8 and firing 17016's
 *  two-line IF branch instead of the planned one-line ELIF). Returns the center when no
 *  sibling covers it (the common case: no behavior change), else the center of the largest
 *  exclusive piece, or null when the target is fully covered (fail closed: no blind tap). */
export const visibleTapPoint = (target, others) => {
  const c = { x: target.x + (target.w >> 1), y: target.y + (target.h >> 1) };
  const blocks = (others || []).filter((r) => r && r.w > 0 && r.h > 0);
  const covers = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
  if (!blocks.some((r) => covers(c, r))) return c;
  let pieces = [{ x: target.x, y: target.y, w: target.w, h: target.h }];
  for (const o of blocks) {
    const next = [];
    for (const p of pieces) {
      const ix0 = Math.max(p.x, o.x), iy0 = Math.max(p.y, o.y);
      const ix1 = Math.min(p.x + p.w, o.x + o.w), iy1 = Math.min(p.y + p.h, o.y + o.h);
      if (ix0 >= ix1 || iy0 >= iy1) { next.push(p); continue; }
      if (ix0 > p.x) next.push({ x: p.x, y: p.y, w: ix0 - p.x, h: p.h });
      if (ix1 < p.x + p.w) next.push({ x: ix1, y: p.y, w: p.x + p.w - ix1, h: p.h });
      if (iy0 > p.y) next.push({ x: ix0, y: p.y, w: ix1 - ix0, h: iy0 - p.y });
      if (iy1 < p.y + p.h) next.push({ x: ix0, y: iy1, w: ix1 - ix0, h: p.y + p.h - iy1 });
    }
    pieces = next;
    if (!pieces.length) return null;
  }
  pieces.sort((a, b) => (b.w * b.h) - (a.w * a.h));
  const best = pieces[0];
  return { x: best.x + (best.w >> 1), y: best.y + (best.h >> 1) };
};

/** Waits that need a FINGER (vm.js ROP6_VM_SEAM_KINDS.tap + .verdict). Any other
 *  wait name is a host-driven motion park that resolves by itself. */
export const TAP_WAITS = Object.freeze(['text', 'printpopup', 'itempop', 'choice']);
export const VERDICT_WAITS = Object.freeze(['qte', 'minigame']);
export const PLAYER_WAITS = Object.freeze([...TAP_WAITS, ...VERDICT_WAITS, 'talent']);

export const waitsOf = (ds) => String(ds.rop6Waits || '').split(',').filter(Boolean);
export const popupOf = (ds) => { const p = String(ds.rop6Popup || ''); return p && p !== 'pending' ? p : ''; };
export const statusOf = (ds) => String(ds.rop6Play || '').split(':')[0];
export const blockOf = (ds) => (ds.rop6Block === undefined || ds.rop6Block === '' ? null : Number(ds.rop6Block));

/**
 * Whether a field transition is still in flight in the published dataset.
 * A nonempty hold or a positive owed cross or a cross status means the
 * empty waits frontier is transient and must not read as quiet.
 * @param {object} ds dataset snapshot
 * @returns {boolean}
 */
export function fieldTransitionPending(ds) {
  return Boolean(ds?.rop6Hold) || Number(ds?.rop6CrossOwed) > 0 || statusOf(ds || {}) === 'cross';
}

/**
 * Whether the timed ItemPop is in hold before any queued close.
 * The published state is 1 only in hold and the closing flag marks a queued or running close.
 * @param {object} ds dataset snapshot
 * @returns {boolean}
 */
export function itemPopReady(ds) {
  return ds?.rop6ItemPop === '1' && ds?.rop6ItemPopClosing !== '1';
}

/**
 * Whether a snapshot proves the first quiet field HUD painted with the ingame guide active.
 * The marker alone is not enough because a busy or transitioning field must not dismiss it.
 * @param {object} ds dataset snapshot
 * @returns {boolean}
 */
export function ingameEntryGuideReady(ds) {
  if (!ds || ds.rop6State !== 'play') return false;
  if (!String(ds.rop6EntryGuide || '').startsWith('ingame:')) return false;
  if (waitsOf(ds).length > 0 || popupOf(ds) || fieldTransitionPending(ds)) return false;
  if (String(ds.rop6Inven || '').startsWith('shown')) return false;
  if (String(ds.rop6MenuScreen || '').startsWith('open')) return false;
  if (parseHits(ds.rop6HudHits).length === 0) return false;
  return statusOf(ds) === 'done' || Number(ds.rop6FieldIdle) >= 30;
}

/**
 * Dismiss a Form 36 tutorial only after its published phase reaches ready.
 * The helper polls for the same tutorial in ready or legacy phase or for it to disappear or change.
 * Entering and closing phases keep polling without a tap.
 * A ready result then taps once and polls until the tutorial clears.
 * @param {object} ds dataset snapshot that first showed the tutorial
 * @param {Function} readDs reads a fresh dataset snapshot
 * @param {Function} tapCentre performs one real centre tap
 * @param {Function} pollFn polls a fn resolving ok and value or detail
 * @returns {Promise<boolean>} true only when a tap dismissed the tutorial
 */
export async function dismissReadyTutorial(ds, readDs, tapCentre, pollFn) {
  const shown = String(ds?.rop6Tutorial || '');
  if (shown === '') return false;
  const phaseReady = (now) => now?.rop6TutorialPhase === 'ready' || !now?.rop6TutorialPhase;
  const ready = await pollFn(async () => {
    const now = await readDs();
    if (String(now?.rop6Tutorial || '') !== shown) return { ok: true, value: false };
    if (!phaseReady(now)) return { ok: false, detail: `tutorial=${shown} phase=${now?.rop6TutorialPhase || ''}` };
    return { ok: true, value: true };
  }, 10000, 'Form 36 tutorial ready to dismiss');
  if (!ready) return false;
  await tapCentre();
  await pollFn(async () => {
    const now = await readDs();
    return String(now?.rop6Tutorial || '') === '' ? { ok: true, value: now } : { ok: false, detail: `tutorial=${now?.rop6Tutorial || ''}` };
  }, 10000, 'Form 36 tutorial dismisses');
  return true;
}

/** `rop6Swap` = "fieldNo:band" of the last ShowField record swap = the shown map. */
export function mapOf(ds) {
  const m = /^(\d+):(\d+)$/.exec(String(ds.rop6Swap || ''));
  return m ? { map: +m[1], band: +m[2] } : null;
}
export function camOf(ds) {
  const m = /^(-?\d+),(-?\d+)$/.exec(String(ds.rop6FieldCam || ''));
  return m ? [+m[1], +m[2]] : null;
}
/** `rop6Cross` = the loop's chased fire path ("field-tap:3:4030>inven-merge-pop:7015>..."). */
export const crossOf = (ds) => String(ds.rop6Cross || '').split('>').filter(Boolean);

/** rop6FieldHits -> Map uid -> {x,y,w,h,pending,hidden,set} (field-space rects). */
export function castOf(ds) {
  const out = new Map();
  for (const h of parseHits(ds.rop6FieldHits)) {
    const m = /^uid(\d+)(?:@(set(\d+)|hidden))?$/.exec(h.name);
    if (!m) continue;
    out.set(+m[1], {
      x: h.x,
      y: h.y,
      w: h.w,
      h: h.h,
      pending: m[3] !== undefined,
      hidden: m[2] === 'hidden',
      set: m[3] === undefined ? null : +m[3],
    });
  }
  return out;
}

/** rop6FieldUids -> Map uid -> {set,motion,x,y,drawn,parts,cut} (per-frame live sprites). */
export function liveUidsOf(ds) {
  const out = new Map();
  for (const tok of String(ds.rop6FieldUids || '').split(';')) {
    if (!tok) continue;
    const m = /^(\d+):(-?\d+):(-?\d+):(-?\d+),(-?\d+):(\d+)\/(\d+):(-?\d+)$/.exec(tok);
    if (!m) continue;
    out.set(+m[1], { set: +m[2], motion: +m[3], x: +m[4], y: +m[5], drawn: +m[6], parts: +m[7], cut: +m[8] });
  }
  return out;
}

/** The live QTE: kind + verdict from rop6Verdict, scalars from rop6QteLive. */
export function qteOf(ds) {
  const v = /^qte:([A-Za-z]+):(\d)$/.exec(String(ds.rop6Verdict || ''));
  if (!v) return null;
  const out = { kind: v[1], verdict: +v[2], phase: null, bar: null, rate: null, pos: null, inWindow: false, window: false, taps: 0, holding: false, cx: null, cy: null, live: false };
  const live = String(ds.rop6QteLive || '');
  if (live) {
    out.live = true;
    for (const tok of live.split(':').slice(1)) {
      const m = /^(ph|bar|r|pos|inw|win|frm|tap|h|nd|cx|cy)(.*)$/.exec(tok);
      if (!m) continue;
      const num = Number(m[2]);
      const val = m[2] === '' || m[2] === '-' || m[2] === 'null' || Number.isNaN(num) ? null : num;
      if (m[1] === 'ph') out.phase = val;
      else if (m[1] === 'bar') out.bar = val;
      else if (m[1] === 'r') out.rate = val;
      else if (m[1] === 'pos') out.pos = val;
      else if (m[1] === 'inw') out.inWindow = val === 1;
      else if (m[1] === 'win') out.window = val === 1;
      else if (m[1] === 'tap') out.taps = val ?? 0;
      else if (m[1] === 'h') out.holding = val === 1;
      else if (m[1] === 'cx') out.cx = val;
      else if (m[1] === 'cy') out.cy = val;
    }
  }
  return out;
}

/** [TXF] The page's own record of the last timing-QTE touch-down (rop6TqPress, written at pointerdown by TQ's
 *  rop6TqDown): `${n}:tk${tick}:ph${phase}:pos${pos}:inw${0|1}:frm${frames}:${verdicts JSON}`. `verdict` = the first
 *  QTE verdict the down produced (1 win, 2 lose; null when the press was not judged). [PG6-30] the down only
 *  ENTERS the 30-frame ResultCommon hold, so the synchronous record carries `verdicts: []` (verdict null) and
 *  the verdict fires ~30 ticks later (`verdict:qte:<block>` in rop6Cross) — winQte waits that out and fills
 *  `verdict` in from the judged landing (inw) plus the fresh cross fire. */
export function parseTqPress(raw) {
  const m = /^(\d+):tk(\d+):ph(-?\d+):pos(-?\d+):inw([01]):frm(\d+):(.*)$/.exec(String(raw || ''));
  if (!m) return null;
  let verdicts = null;
  try { verdicts = JSON.parse(m[7]); } catch { verdicts = m[7]; }
  const q = Array.isArray(verdicts) ? verdicts.find((v) => v && v.kind === 'qte') : null;
  return { n: +m[1], tick: +m[2], phase: +m[3], pos: +m[4], inw: m[5] === '1', frames: +m[6], verdict: q ? q.verdict : null, scp: q ? q.scp : null, verdicts };
}

/** [p6-INT5] H-QX-TXF item 1 (exact handoff text, QX1 §10): the rush/release widget
 *  the page publishes in DESIGN units (rop6QteFill, app.js): `kind:state:bar<p>:
 *  left<frames>/<budget>:c<x>,<y>,<r>:held<n>:frz<n>`. */
const qxFillOf = (raw) => {
  const m = /^(rush|release):(\w+):bar(-?\d+):left(-?\d+|-)\/(\d+):c(-?[\d.]+),(-?[\d.]+),(-?[\d.]+|-):held(\d+):frz(\d+)$/.exec(String(raw || ''));
  return m ? { kind: m[1], state: m[2], bar: +m[3], left: m[4] === '-' ? null : +m[4], budget: +m[5], x: +m[6], y: +m[7], r: m[8] === '-' ? null : +m[8] } : null;
};
/** [p6-INT5] H-QX-TXF item 1 (exact handoff text, QX1 §10): the slide checkpoint
 *  chain in DESIGN units (rop6QteSlide, app.js): `i<struck>/<N>:sub<s>:<state>:
 *  t<ts>.<cut>/<budget>:g<guide>|x,y,r,role;...` (roles next/wait/hit in key
 *  order, then idle). `chain` drops the idle checkpoints. */
const qxSlideOf = (raw) => {
  const m = /^i(\d+)\/(\d+):sub(-?\d+):(\w+):t(-?\d+)\.(\d+)\/(\d+):g([^|]*)\|(.*)$/.exec(String(raw || ''));
  if (!m) return null;
  const nodes = m[9] ? m[9].split(';').map((t) => { const [x, y, r, role] = t.split(','); return { x: +x, y: +y, r: +r, role }; }) : [];
  return { struck: +m[1], n: +m[2], state: m[4], chain: nodes.filter((p) => p.role !== 'idle') };
};
/** [p6-TXF4] The tab family's live rings in DESIGN units (rop6QteNodes, app.js [p6-QT]):
 *  `tag:x,y,radius,state,left` per ring, `;`-joined; state = current/appear/success/fail
 *  (qte.js TAB_STATE_NAME). Same shape as QT's own parseRings (rop6-qt-cases.mjs). */
const qtNodesOf = (raw) => String(raw || '').split(';').filter(Boolean).map((h) => {
  const m = /^(\d+):(-?\d+),(-?\d+),(\d+),([a-z]+),(-?\d+|-)$/.exec(h);
  return m ? { tag: +m[1], x: +m[2], y: +m[3], r: +m[4], state: m[5], left: m[6] === '-' ? null : +m[6] } : null;
}).filter(Boolean);

/** Parse the published minigame snapshot (rop6MinigameLive JSON). */
export function minigameOf(ds) {
  const raw = String(ds.rop6MinigameLive || '');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

/**
 * Whether the published touch targets for a minigame have appeared. The live
 * snapshot can land one frame before the first hit list publishes, so touch
 * drivers gate their first tap on this instead of tapping an empty hit list.
 * Games without a listed target gate are ready without published hits.
 * @param {string} game minigame snapshot game name
 * @param {string} rawHits raw rop6MinigameHits dataset string
 * @returns {boolean}
 */
export function minigameTargetsReady(game, rawHits) {
  if (game === 'lockpick') return true;
  const hits = parseHits(rawHits);
  const has = (name) => hits.some((h) => h.name === name && h.w > 0 && h.h > 0);
  if (game === 'scratch') return has('area') && has('CancelBtn');
  if (game === 'rollNumber') return ['W0', 'W1', 'W2', 'W3', 'CancelBtn'].every(has);
  if (game === 'keypad' || game === 'passDecode') return has('KeyEnter');
  if (game === 'dialLock') return has('C');
  return true;
}

/**
 * Build a waitLive predicate for a freshly parked minigame. The predicate
 * requires the snapshot game with no terminal verdict yet and published touch
 * targets. A passDecode cancel may instead ride its standalone CancelBtn
 * while the number keys stay hidden outside mode 0.
 * @param {string} game minigame snapshot game name
 * @param {(live: object) => boolean} [pred] extra live snapshot condition
 * @param {{ cancelOnly?: boolean }} [options] passDecode cancel scoping
 * @returns {(live: object, rawHits: string) => boolean}
 */
export function minigameParked(game, pred = () => true, options = {}) {
  const cancelOnly = options.cancelOnly === true && game === 'passDecode';
  return (live, rawHits) => live.game === game && !live.terminal && (cancelOnly
    ? parseHits(rawHits).some((h) => h.name === 'CancelBtn' && h.w > 0 && h.h > 0)
    : minigameTargetsReady(game, rawHits)) && pred(live);
}

/** [FGR] The live Talent form (TL production form 23): the state JSON from `rop6TalentLive`
 *  ({st, talk:{stop:'act'|'armed'|'closed'|null,...}, sel:{pair,ph,digit}|null, ...}) plus the
 *  TRUE/LIE cells parsed from `rop6TalentHits` (present only while the select phase is open). */
export function talentOf(ds) {
  const raw = String(ds.rop6TalentLive || '');
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    v.hits = parseHits(ds.rop6TalentHits);
    return v;
  } catch { return null; }
}

/** Inventory keys: {shown, slots:[{slot,item,rect}], go, use(slot), ok(slot), add(slot), pass(char), type}.
 *  [TXF3] H-SV3-2(f): an op251 script re-open leaves the inventory up when the next step starts. USE type
 *  (op251 u16@8 == 0) shows GoGame; OK type (u16@8 != 0) hides it (THEATER SetInvenType @0x1a95e6-e8 shows
 *  member +0x2a8 with the type byte: 1 for USE, 0 for OK) and shows OkBut instead of UseBut for the selected
 *  slot (same role 'use': an Ok press arms/fires like USE). `type` is 1/0 when shown (GoGame present or not).
 *  [FGR] `pass(char)` = the `_sgPassBut<char>` twin (shown when passCount > 0 and a slot is selected,
 *  src/ui/rop6/inven.js visibleRoP6InvenCells; the press routes `rop6-inven-pass-armed` -> invenPass). */
export function inventoryOf(ds) {
  const hits = parseHits(ds.rop6InvenHits);
  const slots = [];
  for (const h of hits) {
    const m = /^slot(\d+)i(\d+)$/.exec(h.name);
    if (m) slots.push({ slot: +m[1], item: +m[2], rect: h });
  }
  slots.sort((a, b) => a.slot - b.slot);
  const byName = new Map(hits.map((h) => [h.name, h]));
  const go = byName.get('_sgGoGame') || null;
  const shown = String(ds.rop6Inven || '').startsWith('shown');
  return {
    shown,
    state: String(ds.rop6Inven || ''),
    slots,
    hits,
    go,
    type: shown ? (go ? 1 : 0) : null,
    use: (slot) => byName.get(`_sgUseBut${slot}`) || hits.find((h) => /^_sgUseBut/i.test(h.name) && h.name.endsWith(String(slot))) || null,
    ok: (slot) => byName.get(`_sgOkBut${slot}`) || hits.find((h) => /^_sgOkBut/i.test(h.name) && h.name.endsWith(String(slot))) || null,
    add: (slot) => byName.get(`_sgAddBut${slot}`) || null,
    pass: (char) => byName.get(`_sgPassBut${char}`) || null, // [FGR] the PASS twin of pass slot char (0|1)
    anyUse: hits.find((h) => /use/i.test(h.name)) || null,
    anyOk: hits.find((h) => /okbut/i.test(h.name)) || null,
  };
}

/** A key that changes whenever the game visibly moved (never per-frame scalars). */
export const stateKey = (ds) => [
  ds.rop6Block, ds.rop6Waits, ds.rop6Text, ds.rop6Popup, ds.rop6Verdict, statusOf(ds), ds.rop6Swap,
  crossOf(ds).length, ds.rop6Inven, ds.rop6ItemPop, ds.rop6MenuScreen, ds.rop6Backlog,
].join('|');

/** Pick the rop6* keys (trimmed) for a failure report. */
export function oracleSnapshot(ds) {
  const out = {};
  for (const k of Object.keys(ds)) {
    if (!k.startsWith('rop6')) continue;
    if (k === 'rop6Resident' || k === 'rop6Swaps' || k === 'rop6Forms') continue;
    let v = ds[k];
    if (k === 'rop6Cross') { const p = String(v).split('>'); v = p.length > 12 ? `…${p.slice(-12).join('>')}` : v; }
    out[k] = typeof v === 'string' && v.length > 300 ? `${v.slice(0, 300)}…` : v;
  }
  return out;
}

export class Divergence extends Error {
  constructor(what, expected, got, extra = {}) {
    super(`${what}: expected ${JSON.stringify(expected)} got ${JSON.stringify(got)}`);
    this.name = 'Divergence';
    this.what = what;
    this.expected = expected;
    this.got = got;
    this.extra = extra;
  }
}

/**
 * Tap each counted inventory merge result once at its ready twin.
 * The first ready count sets the expected total and each later ready count must drop by exactly one.
 * The final tap then polls for the merge close marker.
 * @param {Function} readDs reads a fresh dataset snapshot
 * @param {Function} tapHit performs one real tap at a ready hit
 * @param {Function} pollFn polls a fn resolving ok and value or detail
 * @param {number} [timeoutMs] bound for each ready wait and for the close marker wait
 * @returns {Promise<object>} an object with ds and merged and taps fields
 */
export async function tapCountedMergePop(readDs, tapHit, pollFn, timeoutMs = 20000) {
  let expectedLeft = null;
  let taps = 0;
  for (;;) {
    const ready = await pollFn(async () => {
      const now = await readDs();
      const hit = parseHits(now?.rop6ItemPopHits).find((h) => h.name === '_pnlTAll' && h.w > 0 && h.h > 0);
      if (!hit || !itemPopReady(now)) {
        return { ok: false, detail: `pop=${now?.rop6ItemPop || '-'} closing=${now?.rop6ItemPopClosing || '-'} left=${now?.rop6ItemPopLeft || '-'} hits=${now?.rop6ItemPopHits || '-'}` };
      }
      const left = Number(now?.rop6ItemPopLeft);
      if (!Number.isInteger(left) || left < 1 || left > 3) {
        throw new Divergence('the merge popup count publishes in range', '1..3', String(now?.rop6ItemPopLeft || ''));
      }
      if (expectedLeft !== null && left < expectedLeft) {
        throw new Divergence('the merge popup count drops by one', expectedLeft, left);
      }
      if (expectedLeft !== null && left !== expectedLeft) return { ok: false, detail: `left=${left} expected=${expectedLeft}` };
      return { ok: true, value: { ds: now, hit, left } };
    }, timeoutMs, 'the merge popup ready twin');
    await tapHit(ready.hit, ready.ds);
    taps += 1;
    if (ready.left === 1) {
      const ds = await pollFn(async () => {
        const now = await readDs();
        const mark = String(now?.rop6InvenTap || '');
        const closed = mark === 'mergepop-empty' || mark.startsWith('mergefired:');
        return closed ? { ok: true, value: now } : { ok: false, detail: mark };
      }, timeoutMs, 'the merge popup close marker');
      return { ds, merged: String(ds?.rop6InvenTap || ''), taps };
    }
    expectedLeft = ready.left - 1;
  }
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---------------------------------------------------------------------------
// Offline field model (shipped record bytes + the game's own hit-test module)
// ---------------------------------------------------------------------------

let MODS = null;
async function gameModules() {
  if (MODS) return MODS;
  const field = await import(pathToFileURL(path.join(ROOT, 'src', 'packs', 'rop6', 'render', 'field.js')).href);
  const sprite = await import(pathToFileURL(path.join(ROOT, 'src', 'packs', 'rop6', 'render', 'sprite.js')).href);
  MODS = { field, sprite };
  return MODS;
}
const MODEL_CACHE = new Map();

/** The record FILE of map `mapId`: the `slm.png/0.bin` id table (record i carries uid ids[i]).
 *  The table is NOT identity from file 312 on (1_312.bin carries uid 313 ...). [TXF] The page resolves it the
 *  same way since track ID (app.js rop6SlmRecord via field.js createRoP6SlmResolver; record TX1 F1, LANDED). */
let SLM_IDS = null;
async function slmFileOf(mapId) {
  if (!SLM_IDS) {
    try {
      const { field } = await gameModules();
      const raw = fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'));
      SLM_IDS = Array.from(field.parseRoP6SlmIndex(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)).ids);
    } catch { SLM_IDS = []; }
  }
  const i = SLM_IDS.indexOf(mapId);
  return i >= 0 ? i : mapId;
}

/** The field of map `mapId` (record picked through the id table) + every sprite set it
 *  needs, parsed. `{error}` when any byte is missing (callers degrade). */
export async function fieldModel(mapId) {
  if (MODEL_CACHE.has(mapId)) return MODEL_CACHE.get(mapId);
  let model;
  try {
    const { field, sprite } = await gameModules();
    const file = await slmFileOf(mapId);
    const raw = fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${file}.bin`));
    const bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    const parsed = field.parseRoP6Field(bytes, mapId);
    const sprites = new Map();
    for (const c of parsed.children) {
      if (c.type !== field.ROP6_FIELD_TYPE.Sprite || !Number.isInteger(c.setNo) || sprites.has(c.setNo)) continue;
      try {
        const sb = fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${c.setNo}.bin`));
        sprites.set(c.setNo, sprite.parseRoP6SpriteSet(new Uint8Array(sb.buffer, sb.byteOffset, sb.byteLength), c.setNo));
      } catch { /* an unresolved set stays unhittable, like the page before residency */ }
    }
    const view = field.createRoP6FieldView(parsed, { fieldNo: mapId, viewW: DESIGN.w, viewH: DESIGN.h, sprites });
    model = {
      mapId, file, field, view, sprites, fieldW: parsed.header.w, fieldH: parsed.header.h,
      uidObj: new Map(view.objects.map((o) => [o.uid, o])),
      header: parsed.header,
    };
  } catch (e) {
    model = { mapId, error: String(e && e.message ? e.message : e).slice(0, 160) };
  }
  MODEL_CACHE.set(mapId, model);
  return model;
}

/** Which uid (and does it fire) the engine resolves at a FIELD-space point. */
export function modelHit(model, fx, fy) {
  if (!model || model.error) return null;
  const hit = model.field.roP6FieldHitTest(model.view, fx, fy, { sprites: model.sprites });
  return hit ? { uid: hit.uid, fires: !!hit.fires, scriptNum: hit.scriptNum } : null;
}

/** Hit rects of one uid (sprite cut-0 areas, trigger real rect), field-space. */
export function modelRects(model, uid) {
  if (!model || model.error) return [];
  const o = model.uidObj.get(uid);
  if (!o) return [];
  if (o.kind === 'sprite') return model.field.roP6FieldSpriteAreas(o, model.sprites, model.view.zoom).rects;
  return o.real ? [o.real] : [];
}

/** Candidate FIELD points that resolve to `uid` and fire, most robust first
 *  (robustness = the largest margin r in {16,12,8,4,2} with all 8 neighbours at
 *  that distance still resolving to `uid`; ties: nearest the rect centre). */
export function modelCandidates(model, uid) {
  if (!model || model.error) return [];
  const rects = modelRects(model, uid);
  const out = [];
  const seen = new Set();
  for (const R of rects) {
    const n = Math.max(1, Math.ceil(Math.max(R.w, R.h) / 18));
    const sx = Math.max(2, Math.round(R.w / n));
    const sy = Math.max(2, Math.round(R.h / n));
    const cx = R.x + R.w / 2;
    const cy = R.y + R.h / 2;
    const pts = [[Math.round(cx), Math.round(cy)]];
    for (let y = R.y + 1; y < R.y + R.h; y += sy) for (let x = R.x + 1; x < R.x + R.w; x += sx) pts.push([Math.round(x), Math.round(y)]);
    for (const [px, py] of pts) {
      const key = `${px},${py}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const h0 = modelHit(model, px, py);
      if (!h0 || h0.uid !== uid || !h0.fires) continue;
      let r = 0;
      for (const m of [16, 12, 8, 4, 2]) {
        let all = true;
        for (const [ox, oy] of [[m, 0], [-m, 0], [0, m], [0, -m], [m, m], [-m, -m], [m, -m], [-m, m]]) {
          const h = modelHit(model, px + ox, py + oy);
          if (!h || h.uid !== uid) { all = false; break; }
        }
        if (all) { r = m; break; }
      }
      out.push({ x: px, y: py, r, d: Math.hypot(px - cx, py - cy) });
    }
  }
  out.sort((a, b) => (b.r - a.r) || (a.d - b.d));
  return out;
}

/** HUD twins live at the frontier's top corners (VPF-anchored: Menu top-left
 *  0,0,119,120; Item top-right 1114,0,166,86; Toggle top-right 1215,125,65,77).
 *  Field taps inside either corner belong to the HUD, not the field. */
export const HUD_ZONE = Object.freeze({ x: 0, y: 0, w: 124, h: 126 });
export const HUD_ZONE_RIGHT = Object.freeze({ x: 1110, y: 0, w: 170, h: 206 });
const inRect = (x, y, r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const screenOk = (sx, sy) => sx >= 16 && sx <= DESIGN.w - 16 && sy >= 16 && sy <= DESIGN.h - 16 && !inRect(sx, sy, HUD_ZONE) && !inRect(sx, sy, HUD_ZONE_RIGHT);

/** Two uids run the same script (the record's scriptNum, equal and >= 0): a tap the page resolves to the OTHER
 *  one fires the identical band (map 7: uid5's trigger rect lies under uid19's sprite, both script 50 = band 7050). */
export function sameScript(model, a, b) {
  if (!model || model.error) return false;
  const oa = model.uidObj.get(a);
  const ob = model.uidObj.get(b);
  return !!oa && !!ob && Number.isInteger(oa.scriptNum) && oa.scriptNum >= 0 && oa.scriptNum === ob.scriptNum;
}

/** What the page would answer at a field point while NO sprite set is resident yet (its sprites have no live
 *  rect then, so a trigger rect beneath answers): the wrong-script risk of a first tap before the cast loads. */
export function unloadedHit(model, fx, fy) {
  if (!model || model.error) return null;
  const hit = model.field.roP6FieldHitTest(model.view, fx, fy, { sprites: new Map() });
  return hit ? { uid: hit.uid, fires: !!hit.fires, scriptNum: hit.scriptNum } : null;
}

function freshLiveUids(ds, mapId) {
  return String(ds.rop6FieldArt || '').startsWith(`${mapId}:`) ? liveUidsOf(ds) : new Map();
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function hitBandOrRect(model, x, y, r, extraPad = 0) {
  return model && !model.error
    ? model.field.roP6FieldHitBand(x, y, r, model.field.ROP6_FIELD_HIT_PAD + extraPad)
    : inRect(x, y, r);
}

function gridCandidatesForRects(rects) {
  const cands = [];
  for (const r of rects) {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const sx = Math.max(8, Math.round(r.w / 6));
    const sy = Math.max(8, Math.round(r.h / 6));
    cands.push({ x: Math.round(cx), y: Math.round(cy), r: 0, d: 0 });
    for (let y = r.y + 4; y < r.y + r.h - 4; y += sy) {
      for (let x = r.x + 4; x < r.x + r.w - 4; x += sx) {
        cands.push({ x: Math.round(x), y: Math.round(y), r: 0, d: Math.hypot(x - cx, y - cy) });
      }
    }
  }
  return cands;
}

/** Collect earlier-in-table static occluders and live animating patrollers ahead of `uid`. */
function inspectEarlierObjects(model, uid, cast, liveUids) {
  const staticOccluders = [];
  const patrollers = [];
  if (!model || model.error) {
    const castOrder = [...cast.entries()];
    const uidPos = castOrder.findIndex(([id]) => id === uid);
    if (uidPos > 0) {
      for (const [id, r] of castOrder.slice(0, uidPos)) {
        if (!r.hidden && !r.pending && r.w > 0 && r.h > 0 && !sameScript(model, uid, id)) staticOccluders.push(r);
      }
    }
    return { staticOccluders, patrollers };
  }
  const idx = model.view.objects.findIndex((o) => o.uid === uid);
  if (idx <= 0) return { staticOccluders, patrollers };
  for (const eo of model.view.objects.slice(0, idx)) {
    if (eo.kind === 'base' || sameScript(model, uid, eo.uid)) continue;
    if (eo.kind === 'trigger') {
      const c = cast.get(eo.uid);
      if ((c && c.hidden) || (!c && !eo.visible)) continue;
      if (eo.real) staticOccluders.push(eo.real);
      continue;
    }
    if (eo.kind !== 'sprite') continue;
    if (liveUids.size > 0) {
      const lu = liveUids.get(eo.uid);
      if (!lu) continue;
      const sd = model.sprites.get(eo.setNo)?.spriteDatas?.[lu.motion];
      const cuts = sd && Array.isArray(sd.cuts) ? sd.cuts.length : 0;
      if (cuts > 1) {
        patrollers.push({ uid: eo.uid, obj: eo, motion: lu.motion, cuts, rectsByCut: null });
      } else {
        const rs = model.field.roP6FieldSpriteAreas({ ...eo, motion: lu.motion, cut: lu.cut }, model.sprites, model.view.zoom).rects;
        staticOccluders.push(...rs);
      }
    } else {
      const c = cast.get(eo.uid);
      if (c && !c.hidden && !c.pending && c.w > 0 && c.h > 0) staticOccluders.push(c);
    }
  }
  return { staticOccluders, patrollers };
}

function patrollerRectsByCut(model, p) {
  if (!p.rectsByCut) {
    p.rectsByCut = Array.from(
      { length: p.cuts },
      (_, c) => model.field.roP6FieldSpriteAreas({ ...p.obj, motion: p.motion, cut: c }, model.sprites, model.view.zoom).rects,
    );
  }
  return p.rectsByCut;
}

function longestCyclicRun(flags) {
  const n = flags.length;
  let best = 0;
  let cur = 0;
  for (let i = 0; i < n * 2; i += 1) {
    if (flags[i % n]) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return Math.min(best, n);
}

function patrolPointStats(model, patrollers, fx, fy) {
  let blocked = false;
  let minMaxRun = Infinity;
  let minClearRatio = 1;
  const active = [];
  for (const p of patrollers) {
    const byCut = patrollerRectsByCut(model, p);
    // +6 design-px margin covers mobile CSS viewport tap quantization (~3.3 design px/CSS px).
    const clearFlags = byCut.map((rs) => !rs.some((r) => hitBandOrRect(model, fx, fy, r, 6)));
    const clearCount = clearFlags.reduce((n, ok) => n + (ok ? 1 : 0), 0);
    if (clearCount === 0) { blocked = true; minMaxRun = 0; minClearRatio = 0; continue; }
    if (clearCount === p.cuts) continue;
    const maxRun = longestCyclicRun(clearFlags);
    if (maxRun < minMaxRun) minMaxRun = maxRun;
    const ratio = clearCount / p.cuts;
    if (ratio < minClearRatio) minClearRatio = ratio;
    active.push({ ...p, clearFlags, maxRun });
  }
  return { blocked, minMaxRun, minClearRatio, active };
}

// ---------------------------------------------------------------------------
// The toucher
// ---------------------------------------------------------------------------

/**
 * @param {import('playwright-core').Page} page
 * @param {{ base?: string, phone?: boolean, desktop?: boolean, speed?: number, log?: Function }} [opts]
 */
export function createToucher(page, opts = {}) {
  const base = String(opts.base || '').replace(/\/+$/, '');
  const mode = opts.desktop === true || opts.phone === false ? 'mouse' : 'touch';
  const speed = Number.isFinite(opts.speed) && opts.speed > 0 ? opts.speed : 1;
  const sleep = (ms) => page.waitForTimeout(Math.max(1, Math.round(ms / speed)));
  const sink = typeof opts.log === 'function' ? opts.log : null;
  const st = {
    mapKey: null, cam: [0, 0], castValid: false, crossLen: 0, errors: [],
    stats: { taps: 0, drags: 0, reads: 0, pokes: 0, qteGestures: 0 },
    clearedSave: null, trace: [], cdp: null, notes: [],
    strict: false, // DSL v1.1 (the solver's reference executor): nothing advances text for the plan
    pendingItem: null, // the latest expect.item not yet verified (readable only at a quiet frontier): {expected, step (first), last}
    unverified: [], verified: [], // [TXF] run(): claims that could not be read by touch (superseded / plan end) and claims read and matched
    itemPrev: null, // the previous declared expect.item (JSON): a CLAIMED change is read at the next quiet frontier
    lastClaim: null, // [TXF] V-TXF mustFix 1: the LAST declared expect.item {expected, json, from, last, readAt}: read again at the plan end if declared after its last read
    inputs: [], curStep: -1, // the last 60 gestures (design px) tagged with the plan step that made them
    pathLen: null, // run(): the rop6Cross length the current step's fires are counted from
    f6Log: [], // [TXF] run(): every release QTE the port's stale held point pre-filled (F6), with whether a finger touched it
  };
  const logInput = (k, dx, dy) => { st.inputs.push({ t: Date.now() % 1000000, step: st.curStep, k, x: Math.round(dx), y: Math.round(dy) }); if (st.inputs.length > 60) st.inputs.shift(); };
  page.on('pageerror', (err) => st.errors.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 200)}`));
  page.on('console', (m) => { if (m.type() === 'error') st.errors.push(`console:${String(m.text()).slice(0, 200)}`); });
  const note = (msg) => { st.trace.push(msg); if (st.trace.length > 160) st.trace.shift(); if (sink) sink(msg); };
  if (opts.clearedSaveFile) { try { st.clearedSave = JSON.parse(fs.readFileSync(opts.clearedSaveFile, 'utf8')); } catch { /* not cached yet */ } }

  // ---- oracle ---------------------------------------------------------------
  async function readOracle() {
    st.stats.reads += 1;
    const o = await page.evaluate(() => {
      const c = document.getElementById('game');
      if (!c) return { ds: {}, cw: 0, ch: 0, box: null };
      const r = c.getBoundingClientRect();
      return { ds: { ...c.dataset }, cw: c.width, ch: c.height, box: { x: r.x, y: r.y, w: r.width, h: r.height } };
    });
    // map / crossing bookkeeping: a new field view resets the camera silently;
    // once the new field paints (`rop6FieldArt` matches `m.map`), sync `st.cam`
    // from the live per-tick `rop6FieldCam` (FAN wipe nudges move the camera
    // before the first tap).
    const m = mapOf(o.ds);
    const key = m ? `${m.map}:${m.band}` : null;
    if (key !== st.mapKey) { st.mapKey = key; st.cam = [0, 0]; st.castValid = false; }
    const liveCam = m && String(o.ds.rop6FieldArt || '').startsWith(`${m.map}:`) ? camOf(o.ds) : null;
    if (liveCam) st.cam = liveCam;
    const cross = crossOf(o.ds);
    if (cross.length < st.crossLen) st.crossLen = 0;
    return o;
  }
  const dsOf = async () => (await readOracle()).ds;
  /** New crossings since the last call (the camera/cast reset on a swap is keyed on rop6Swap,
   *  never on map-first refires: a band re-fire keeps the same field view). */
  function takeCross(ds) {
    const cross = crossOf(ds);
    const fresh = cross.slice(st.crossLen);
    st.crossLen = cross.length;
    return fresh;
  }
  /**
   * Dismiss the ingame entry guide when a snapshot already proves the genuine quiet HUD.
   * Other snapshots return zero without a page read because the marker check stays pure.
   * @param {object} ds dataset snapshot already read by the caller
   * @returns {Promise<number>} pages dismissed by this call
   */
  async function dismissIngameGuide(ds) {
    if (!ingameEntryGuideReady(ds)) return 0;
    const pages = await dismissEntryGuide(page, 'ingame', { pointer: mode });
    if (pages > 0) note(`dismissed ${pages} ingame entry guide page(s) at a quiet HUD`);
    return pages;
  }
  // ---- the fire log (READ-ONLY) -------------------------------------------------------
  // The page WRITES `rop6Fire` once per gesture it handles (app.js: 20 writers, no reader) and may write the
  // same text twice in a row (`pan:256,0` at a clamp), so the text alone cannot say "THIS gesture wrote it".
  // A MutationObserver created in the page counts every write of the attribute (a record is queued for every
  // set, even of an unchanged value: DOM "handle attribute changes"). Its counter object is reachable only
  // through `fireLogH` (no page global, no dataset write); a navigation destroys it and the next read
  // installs a fresh one on the new document.
  let fireLogH = null;
  async function fireSeq() {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        if (!fireLogH) {
          fireLogH = await page.evaluateHandle(() => {
            const log = { n: 0, on: false };
            const c = document.getElementById('game');
            if (c) {
              new MutationObserver((recs) => { log.n += recs.length; }).observe(c, { attributes: true, attributeFilter: ['data-rop6-fire'] });
              log.on = true;
            }
            return log;
          });
        }
        return await fireLogH.evaluate((log) => (log.on ? log.n : -1));
      } catch {
        if (fireLogH) fireLogH.dispose().catch(() => {});
        fireLogH = null; // the document was replaced (a boot navigates): observe the new one
      }
    }
    return -1;
  }
  /** The `rop6Fire` text written by the page SINCE `mark` (a fireSeq() value), '' when it wrote none. The
   *  count is read BEFORE the dataset, so a counted write is always visible in the text read after it. */
  async function fireAfter(mark) {
    const n = await fireSeq();
    const ds = await dsOf();
    const fired = n >= 0 && mark >= 0 && n > mark;
    return { fired, fire: fired ? String(ds.rop6Fire || '') : '', ds, writes: fired ? n - mark : 0 };
  }

  async function poll(fn, timeoutMs, what, everyMs = 120) {
    const t0 = Date.now();
    let last = '';
    for (;;) {
      const r = await fn();
      if (r.ok) return r.value;
      last = r.detail;
      if (Date.now() - t0 > timeoutMs) throw new Divergence(`timeout: ${what}`, what, String(last).slice(0, 200));
      await sleep(everyMs);
    }
  }

  // ---- input primitives -------------------------------------------------------
  async function clientPoint(dx, dy) {
    return page.evaluate(([lx, ly]) => {
      const c = document.getElementById('game');
      const r = c.getBoundingClientRect();
      // [p6-INT5] DP PH-15: map by the CSS size the host maps taps by (rop6ToDesign) — the backing is
      // css x min(dpr, 2), so c.width is 2x the CSS width on a 3x phone (the txf branch predates PH-15).
      // [FGR] DP PH-15: map through the CSS rect (was c.width/height: 2x off on the phone since the
      // backing is min(dpr,2) x CSS; the page inverts through rop6DpCss too). QT precedent 0c83de65.
      const x = r.left + (lx * Math.floor(r.width)) / 1280;
      const y = r.top + (ly * Math.floor(r.height)) / 768;
      const el = document.elementFromPoint(x, y);
      return { x, y, top: el ? (el.id || el.tagName) : 'null' };
    }, [dx, dy]);
  }
  /**
   * One finger tap at a design point (real touchscreen tap / mouse click).
   * The optional onDispatch hook runs just before the physical input.
   */
  async function tap(dx, dy, o = {}) {
    const m = await clientPoint(dx, dy);
    if (o.top !== false && m.top !== 'game') throw new Divergence('tap lands on the canvas', 'game', m.top, { dx, dy });
    logInput('tap', dx, dy);
    o.onDispatch?.();
    if (mode === 'touch') await page.touchscreen.tap(m.x, m.y);
    else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
    st.stats.taps += 1;
    if (o.settle !== 0) await sleep(o.settle ?? 130);
    return m;
  }
  async function cdpSession() {
    if (!st.cdp) st.cdp = await page.context().newCDPSession(page);
    return st.cdp;
  }
  /** One finger gesture along a design-space polyline (`sub` extra points per segment). */
  async function dragPath(pts, o = {}) {
    const sub = o.sub ?? 0;
    logInput('drag', pts[0][0], pts[0][1]);
    const path2 = [];
    for (let i = 1; i < pts.length; i += 1) {
      path2.push(pts[i - 1]);
      for (let k = 1; k <= sub; k += 1) {
        const f = k / (sub + 1);
        path2.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
      }
    }
    path2.push(pts[pts.length - 1]);
    const css = await page.evaluate((dpts) => {
      const c = document.getElementById('game');
      const r = c.getBoundingClientRect();
      void c; // [p6-INT5] DP PH-15: map by the CSS rect (the backing is css x min(dpr, 2))
      // [FGR] DP PH-15: map through the CSS rect (was c.width/height: 2x off on the phone). QT precedent 0c83de65.
      return dpts.map(([lx, ly]) => ({ x: r.left + (lx * Math.floor(r.width)) / 1280, y: r.top + (ly * Math.floor(r.height)) / 768 }));
    }, path2);
    if (mode === 'touch') {
      const cdp = await cdpSession();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[0].x, y: css[0].y, id: 1 }] });
      for (let i = 1; i < css.length; i += 1) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css[i].x, y: css[i].y, id: 1 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(css[0].x, css[0].y);
      await page.mouse.down();
      for (let i = 1; i < css.length; i += 1) await page.mouse.move(css[i].x, css[i].y);
      await page.mouse.up();
    }
    st.stats.drags += 1;
    if (o.settle !== 0) await sleep(o.settle ?? 400);
  }
  const drag = (x0, y0, x1, y1, moves = 10, o = {}) => dragPath([[x0, y0], [x1, y1]], { sub: Math.max(0, moves - 1), ...o });

  // ---- boot (HARNESS-ONLY legs; every tap in them is still a real gesture) --------
  async function bootPage(query = '') {
    await page.goto(`${base}/?game=6${query}`, { waitUntil: 'domcontentloaded' });
    st.mapKey = null; st.cam = [0, 0]; st.castValid = false; st.crossLen = 0;
    const settled = await poll(async () => {
      const ds = await dsOf();
      const painted = /^\d+\/\d+$/.test(String(ds.rop6Paint || ''));
      const ok = ds.rop6State === 'refused' || ds.rop6State === 'play' || (ds.rop6State === 'title' && painted) || ds.rop6State === 'screenrate' || ds.rop6State === 'mainmenu';
      return ok ? { ok: true, value: ds } : { ok: false, detail: `state=${ds.rop6State} paint=${ds.rop6Paint || '-'}` };
    }, 120000, 'boot settles', 150);
    return settled;
  }
  async function screenRateCells() {
    return page.evaluate(async () => {
      const ftt = await import('/src/platform/primitives/ftt-container.js');
      const srm = await import('/src/packs/rop6/ui/screen-rate.js');
      const res = await fetch('/assets6/containers/gameui.png');
      const bytes = new Uint8Array(await res.arrayBuffer());
      const parsed = ftt.parseFttContainer(bytes, { name: 'gameui.png' });
      const kids = [];
      const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
      walk(parsed.entries);
      const dec = new Map();
      for (const k of kids) dec.set(k.path, ftt.decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
      const mount = srm.mountRoP6ScreenRate(dec.get('/1/30'), dec.get('/0'), {});
      if (mount.refusal) throw new Error(`screenrate-mount:${mount.refusal}`);
      const byName = {};
      for (const [nm, el] of mount.byName) byName[nm] = el.rect;
      return byName;
    });
  }
  /** Title tap -> (first-run ScreenRate: type-1 + Decision) -> hub, then the mainmenu guide when present. */
  async function titleToHub() {
    await tap(640, 384, { settle: 700 });
    // [TXF] closed loop (guest frames are 2x slower since TK): wait for the title to hand over, never a fixed settle
    let ds = await poll(async () => {
      const d = await dsOf();
      return d.rop6State === 'screenrate' || d.rop6State === 'mainmenu' ? { ok: true, value: d } : { ok: false, detail: `state=${d.rop6State}` };
    }, 30000, 'the title hands over (screenrate | mainmenu)');
    if (ds.rop6State === 'screenrate') {
      const cells = await screenRateCells();
      const t1 = cells.m_pnlTouch_ScreenTypeBtn1;
      const td = cells.m_pnlTouch_DecisionBtn;
      await tap(t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), { settle: 500 });
      await tap(td.x + (td.w >> 1), td.y + (td.h >> 1), { settle: 700 });
    }
    ds = await poll(async () => {
      const d = await dsOf();
      return d.rop6State === 'mainmenu' ? { ok: true, value: d } : { ok: false, detail: `state=${d.rop6State}` };
    }, 30000, 'hub mounts');
    const guidePages = await dismissEntryGuide(page, 'mainmenu', { pointer: mode });
    if (guidePages > 0) {
      note(`titleToHub dismissed ${guidePages} mainmenu entry guide page(s)`);
      ds = await dsOf();
    }
    return ds;
  }
  async function waitPlay(what) {
    return poll(async () => {
      const d = await dsOf();
      return d.rop6State === 'play' ? { ok: true, value: d } : { ok: false, detail: `state=${d.rop6State}` };
    }, 30000, what);
  }
  /** A same-origin document that does NOT run the game: the place to rewrite localStorage. The
   *  game page flushes its own in-memory state on unload, which would overwrite a transplant done
   *  while it is still alive (an intermittent lost `clear all` before this). */
  async function neutralPage() {
    await page.goto(`${base}/styles.css`, { waitUntil: 'domcontentloaded' });
  }
  /** Every localStorage key the game keeps (save envelope, server snapshot, port files). */
  async function snapshotStorage() {
    return page.evaluate(() => {
      const out = {};
      try { for (const k of Object.keys(localStorage)) out[k] = localStorage.getItem(k); } catch { /* private mode */ }
      return out;
    });
  }
  async function restoreStorage(snap) {
    await page.evaluate((entries) => {
      try {
        localStorage.clear();
        for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
      } catch { /* private mode */ }
    }, snap);
  }
  /** Boot a production page from a saved state and CONTINUE by the hub's continue twin
   *  (1149,195). `save` is the `roomofprey6.save` envelope string, or a storage snapshot
   *  object (every key: what consoleClearAll()/snapshotStorage() return). */
  async function bootFromSave(save) {
    let input = save;
    if (input && typeof input === 'object' && ArrayBuffer.isView(input)) input = new TextDecoder('utf-8').decode(input); // saveBytes: the envelope's UTF-8 JSON text
    if (typeof input === 'string' && !input.trim().startsWith('{') && input.length < 1024 && fs.existsSync(input)) input = fs.readFileSync(input, 'utf8'); // a file path
    if (typeof input === 'string' && input.trim().startsWith('{')) {
      let parsed = null;
      try { parsed = JSON.parse(input); } catch { parsed = null; }
      if (parsed && typeof parsed === 'object' && typeof parsed['roomofprey6.save'] === 'string') input = parsed; // a whole storage snapshot
    }
    const snap = typeof input === 'string' ? { 'roomofprey6.save': input } : input;
    const env = snap && snap['roomofprey6.save'];
    if (typeof env !== 'string' || env.length < 100) throw new Divergence('bootFromSave: a save envelope string or storage snapshot', 'envelope>=100', typeof env === 'string' ? env.length : typeof env);
    await neutralPage();
    await restoreStorage(snap);
    await bootPage('');
    await titleToHub();
    await tap(1149, 195, { settle: 800 });
    const ds = await waitPlay('continue enters play');
    takeCross(ds);
    note(`bootFromSave -> play block ${ds.rop6Block}`);
    return ds;
  }
  /** HARNESS-ONLY staging: write a fresh engine save at block N through the
   *  engine's own save writer, then continue by touch (MG1's precedent). Field
   *  maps are not shown; fine for minigame/QTE blocks, not for field plans. */
  async function bootFromBlock(block) {
    await neutralPage();
    await page.evaluate(async (N) => {
      const save = await import('/src/packs/rop6/core/save.js');
      try { localStorage.clear(); } catch { /* private mode */ }
      const gs = save.createRoP6GameSwitch({});
      gs.setCurEpisodeIdx(0);
      const vmBlob = new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] }));
      save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
    }, block);
    await bootPage('');
    const r = await dsOf();
    if (String(r.rop6Resume || '').indexOf(`${block}:saved`) !== 0) throw new Divergence('staged save resumes', `${block}:saved`, r.rop6Resume);
    await titleToHub();
    // A staged QTE can arm on entry. An 800ms sleep consumes 24 ticks,
    // including most of block 66097's five-tick release window.
    await tap(1149, 195, { settle: 0 });
    const ds = await poll(async () => {
      const d = await dsOf();
      return d.rop6State === 'play' && d.rop6Block
        ? { ok: true, value: d } : { ok: false, detail: `state=${d.rop6State} block=${d.rop6Block}` };
    }, 30000, `play starts at staged block ${block}`, 35);
    if (String(ds.rop6Block) !== String(block)) throw new Divergence('play runs the staged block', String(block), ds.rop6Block);
    takeCross(ds);
    note(`bootFromBlock ${block}`);
    return ds;
  }
  /** Hub -> episode screen. */
  async function hubToEpisode() {
    await tap(247, 340, { settle: 900 });
    const ds = await poll(async () => {
      const d = await dsOf();
      return d.rop6State === 'episode' && d.rop6EpisodeReady === 'forms:28,25' ? { ok: true, value: d } : { ok: false, detail: `state=${d.rop6State} ready=${d.rop6EpisodeReady}` };
    }, 30000, 'episode screen + forms ready');
    const guidePages = await dismissEntryGuide(page, 'episode', { pointer: mode });
    if (guidePages > 0) {
      note(`hubToEpisode dismissed ${guidePages} episode entry guide page(s)`);
      return dsOf();
    }
    return ds;
  }
  /** The shipped debug console (coupon entry -> TOKEN -> submit -> `clear all`):
   *  lists every story; commits at RESTART. Returns the cleared save envelope. */
  async function consoleClearAll() {
    await neutralPage();
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
    await bootPage('');
    await titleToHub();
    await hubToEpisode();
    await poll(async () => {
      await tap(107, 350, { settle: 600, top: false });
      const d = await dsOf();
      return d.rop6Coupon === 'recommend:shown' ? { ok: true, value: d } : { ok: false, detail: `coupon=${d.rop6Coupon}` };
    }, 20000, 'coupon AddBtn opens the recommend form', 300);
    await tap(741, 224, { settle: 300, top: false });
    await page.locator('#rop6-eb-field').click();
    await page.keyboard.type('TOKEN9');
    await tap(1052, 224, { settle: 900, top: false });
    await poll(async () => {
      const d = await dsOf();
      return d.rop6Console === 'open' ? { ok: true, value: d } : { ok: false, detail: `console=${d.rop6Console}` };
    }, 20000, 'submit opens the console');
    await page.locator('#rop6-eb-cmd').fill('clear all');
    await page.keyboard.press('Enter');
    const shut = await poll(async () => {
      const d = await dsOf();
      return d.rop6Console === 'closed:RESTART' ? { ok: true, value: d } : { ok: false, detail: `console=${d.rop6Console}` };
    }, 20000, 'clear all commits at RESTART');
    // [TXF] the RESTART flush (play.doSave + the files mirror that writes the server snapshot) runs on the console's
    // dismiss edge inside rop6DcPoll (app.js:27427), which since TK runs once per GUEST tick (30 fps, app.js:30406), so
    // it lands up to a tick AFTER `closed:RESTART` is published at the submit (app.js:26913). Leaving the page at once
    // lost it in 2 of 4 menu-row boots (.analysis/qa/run-20261001-121327-7uiqz). Closed loop on the page's own published
    // tick counter (rop6Tick `${run}/...`): 2 more guest ticks, then leave.
    const tickOf = (d) => Number(String(d.rop6Tick || '').split('/')[0]);
    const tick0 = tickOf(shut);
    await poll(async () => {
      const d = await dsOf();
      return tickOf(d) >= tick0 + 2 ? { ok: true, value: d } : { ok: false, detail: `rop6Tick=${d.rop6Tick} (closed at ${shut.rop6Tick})` };
    }, 10000, 'the RESTART flush ran (2 guest ticks after the dismiss)', 40);
    // `clear all` commits at RESTART: the server snapshot / port files land on the guest tick after the
    // dismiss (above); the snapshot is taken on a neutral page AFTER the unload (taken before the flush it
    // holds 2 of the 5 keys and restores an uncleared game)
    await neutralPage();
    const snap = await snapshotStorage();
    if (!snap['roomofprey6.save'] || snap['roomofprey6.save'].length < 100) throw new Divergence('clear all wrote a save', 'envelope', snap['roomofprey6.save'] ? snap['roomofprey6.save'].length : null);
    if (!snap['roomofprey6.files.moderncity_state_v1.dat']) throw new Divergence('clear all flushed the server snapshot', 'moderncity_state_v1.dat', Object.keys(snap));
    st.clearedSave = snap;
    if (opts.clearedSaveFile) { try { fs.writeFileSync(opts.clearedSaveFile, JSON.stringify(snap)); } catch { /* cache is optional */ } }
    return snap;
  }
  /** Episode-screen mission row N (= the SET_16 goal index N) -> its Start twin. [FGR] Since EP the
   *  screen publishes the twins themselves (`start-<slot>-g<goal>` in rop6EpisodeHits) and no longer publishes
   *  the legacy rop6EpisodeListed vector on the list tap — so the row is found by its twin and struck on the
   *  twin's own centre (the published rects match the old slot geometry exactly: slot 2 = (980,441,114,85)).
   *  [FGR] Ladder rows past the viewport (a 12-row scrollable list, `rop6EpisodeScroll pos/max:count:state`)
   *  are flicked into full view first (a real drag on the row background, like a player): only a fully
   *  visible twin (unclipped h, inside the list band) is struck, never a clipped or off-screen one. */
  async function startMissionRow(goal) {
    const twinsOf = (d) => parseHits(d.rop6EpisodeHits).filter((h) => /^start-\d+-g\d+$/.test(h.name));
    const listedOf = (d) => {
      const m = /^\d+:([\d,]*)$/.exec(String(d.rop6EpisodeListed || ''));
      return m && m[1] ? m[1].split(',').map(Number) : [];
    };
    const fullyVisible = (h) => h && h.h >= 80 && h.y >= 200 && h.y + h.h <= 760;
    await openEpisodeList(page, (x, y) => tap(x, y, { settle: 100 }));
    let ds = await dsOf();
    let twins = twinsOf(ds);
    let lastScrollDetail = '';
    for (let f = 0; f < 6; f += 1) {
      const hit = twins.find((h) => Number(h.name.split('-g')[1]) === goal);
      if (fullyVisible(hit)) break;
      const listed = listedOf(ds);
      if (listed.indexOf(goal) < 0) throw new Divergence('mission row listed on the episode screen', goal, twins.map((h) => h.name));
      // the goal is listed but not fully in view: flick toward it (up = later rows enter from the bottom).
      // One fast move: the container snaps back past the plain snap unless the gesture carries flick
      // velocity (rop6EpisodeRelease `<value>:<speed|-1>:<target|-1>`), and CDP round-trips dominate the
      // gesture time — interpolated points only slow it below the flick threshold.
      const up = !hit || hit.y + (hit.h >> 1) >= 465;
      const before = twins.map((h) => h.name).sort().join(',');
      await drag(600, up ? 650 : 150, 600, up ? 150 : 650, 1, { settle: 300 });
      try {
        ds = await poll(async () => {
          const d = await dsOf();
          if (d.rop6State !== 'episode') throw new Divergence('the flick launches no mission', 'episode', `${d.rop6State} block=${d.rop6Block}`, { goal });
          const now = twinsOf(d).map((h) => h.name).sort().join(',');
          return now !== before ? { ok: true, value: d } : { ok: false, detail: `twins=${now || '(none)'} scroll=${d.rop6EpisodeScroll || '?'} rel=${d.rop6EpisodeRelease || '?'}` };
        }, 3000, 'the episode list scrolls');
      } catch (e) {
        // [p6-FGR] a no-op flick (a slow gesture snaps back: rel value 0, target -1) retries: only the
        // scroll timeout is retryable — a launched mission is a real divergence and rethrows.
        if (!(e instanceof Divergence) || e.what !== 'timeout: the episode list scrolls') throw e;
        lastScrollDetail = e.got;
        ds = await dsOf();
      }
      twins = twinsOf(ds);
    }
    if (!fullyVisible(twins.find((h) => Number(h.name.split('-g')[1]) === goal))) throw new Divergence('the episode list scrolls to the goal row', goal, lastScrollDetail || twins.map((h) => h.name));
    // the strike needs a LIVE list: tab-switch alpha and flick momentum gate it (`gated`).
    // Settle the transition + the scroll, keeping the goal twin fully visible throughout.
    ds = await poll(async () => {
      const d = await dsOf();
      if (d.rop6State !== 'episode') throw new Divergence('the list settles on the episode screen', 'episode', `${d.rop6State} block=${d.rop6Block}`, { goal });
      const sc = /^(\d+)\/(\d+):(\d+):(\w+)$/.exec(String(d.rop6EpisodeScroll || ''));
      const calm = String(d.rop6EpisodeTrans || 'idle') === 'idle' && (!sc || sc[4] === 'idle');
      const hit = twinsOf(d).find((h) => Number(h.name.split('-g')[1]) === goal);
      const vis = fullyVisible(hit);
      return calm && vis ? { ok: true, value: d } : { ok: false, detail: `trans=${d.rop6EpisodeTrans || '?'} scroll=${sc ? sc[4] : '?'} twin=${hit ? `${hit.y},${hit.h}` : '(none)'}` };
    }, 8000, 'the episode list goes live with the goal in view');
    twins = twinsOf(ds);
    const twin = twins.find((h) => Number(h.name.split('-g')[1]) === goal);
    if (!twin) throw new Divergence('mission row listed on the episode screen', goal, twins.map((h) => h.name));
    if (!fullyVisible(twin)) throw new Divergence('mission row flicked into full view', 'unclipped twin in the list band', `${twin.name} ${twin.x},${twin.y},${twin.w},${twin.h}`, { gap: 'episode-list-scroll' });
    const slot = Number(/^start-(\d+)-g\d+$/.exec(twin.name)[1]);
    const mark = await fireSeq();
    await tap(twin.x + (twin.w >> 1), twin.y + (twin.h >> 1), { settle: 1200 });
    const { fire } = await fireAfter(mark);
    if (!fire.startsWith('tap:episode:row:started')) throw new Divergence('row Start twin fires', 'tap:episode:row:started', fire, { slot, twin: twin.name });
    await waitPlay(`mission row ${goal} enters play`);
    const d2 = await dsOf();
    takeCross(d2);
    note(`startMissionRow goal ${goal} slot ${slot} -> block ${d2.rop6Block}`);
    return d2;
  }
  /** [FGR] Episode-screen tab switch by the arrow twins (ladder entries live on epi tabs 1-5).
   *  Reads the current tab from rop6EpisodeTabs (`cur/total:list`), steps the published arrow-left /
   *  arrow-right twins toward `epi`, polling the cur change after each tap (the switch animates).
   *  Fail-closed: not on the episode screen / unknown tab shape / tab missing / arrow twin missing /
   *  `exit:` (no further tab that way). */
  async function switchEpisodeTab(epi) {
    if (!Number.isInteger(epi)) throw new Divergence('episode tab', 'integer', epi);
    const tabsOf = (d) => {
      const m = /^(\d+)\/(\d+):([\d,]*)$/.exec(String(d.rop6EpisodeTabs || ''));
      return m ? { cur: +m[1], total: +m[2], list: m[3] ? m[3].split(',').map(Number) : [] } : null;
    };
    let ds = await dsOf();
    if (ds.rop6State !== 'episode') throw new Divergence('episode screen for a tab switch', 'episode', ds.rop6State);
    let t = tabsOf(ds);
    if (!t) throw new Divergence('episode tabs published', 'cur/total:list', ds.rop6EpisodeTabs || '');
    if (t.list.indexOf(epi) < 0) throw new Divergence('episode tab exists', t.list, epi);
    // the strip is FILTERED (minted stores show a subset, e.g. `1/2:2,3`): navigate by list POSITIONS.
    for (let guard = 0; guard < 12 && t.list[t.cur] !== epi; guard += 1) {
      const dir = t.list.indexOf(epi) > t.cur ? 'right' : 'left';
      const twin = parseHits(ds.rop6EpisodeHits).find((h) => h.name === `arrow-${dir}`);
      if (!twin) throw new Divergence(`arrow-${dir} twin published`, `arrow-${dir}`, parseHits(ds.rop6EpisodeHits).map((h) => h.name));
      const mark = await fireSeq();
      await tap(twin.x + (twin.w >> 1), twin.y + (twin.h >> 1), { settle: 600 });
      const { fire } = await fireAfter(mark);
      if (!fire.startsWith('tap:episode:arrow:')) throw new Divergence('arrow tap switches tabs', 'tap:episode:arrow:*', fire, { epi, cur: t.list[t.cur] });
      if (fire.indexOf('exit:') >= 0) throw new Divergence('a further tab that way', `to:*`, fire, { gap: 'episode-tab-exit', epi, cur: t.list[t.cur] });
      const from = t.cur;
      ds = await poll(async () => {
        const d = await dsOf();
        const c = tabsOf(d);
        return c && c.cur !== from && d.rop6EpisodeTrans === 'idle' ? { ok: true, value: d } : { ok: false, detail: `tab=${c ? c.cur : '?'}` };
      }, 8000, `episode tab moves ${dir} from strip index ${from}`);
      t = tabsOf(ds);
      if (t.list.indexOf(epi) < 0) throw new Divergence('episode tab still exists after the move', t.list, epi);
    }
    if (t.list[t.cur] !== epi) throw new Divergence('episode tab reached', epi, t.list[t.cur]);
    note(`switchEpisodeTab -> epi ${epi} (strip ${t.cur}/${t.total}:${t.list.join(',')})`);
    return ds;
  }
  /** Console `clear all` (once per toucher; cached) -> episode menu -> Start twin of row N. */
  async function bootFromMenuRow(row) {
    const goal = typeof row === 'object' && row ? row.episodeRow : row;
    if (!Number.isInteger(goal)) throw new Divergence('bootFromMenuRow: an integer row', 'integer', row);
    if (!st.clearedSave) await consoleClearAll();
    await neutralPage();
    await restoreStorage(st.clearedSave);
    await bootPage('');
    await titleToHub();
    await hubToEpisode();
    return startMissionRow(goal);
  }
  /** Boot per a plan's `start`: {episodeRow}|{block}|{save: envelope|path|snapshot}. The solver's v1.1 start also
   *  carries `setup` (host verbs), `map`, `hands`: only the row / block / save have a TOUCH route. */
  async function bootFromStart(start) {
    if (!start || typeof start !== 'object') throw new Divergence('plan.start', 'object', start);
    if (Number.isInteger(start.episodeRow)) return bootFromMenuRow(start.episodeRow);
    if (start.checkpoint) throw new Divergence('plan.start has a touch route', 'episodeRow|block|save', 'checkpoint (a carried store)', { gap: 'start-checkpoint' });
    if (Number.isInteger(start.block)) return bootFromBlock(start.block);
    if (typeof start.save === 'string' || (start.save && typeof start.save === 'object')) return bootFromSave(start.save); // envelope | path | storage snapshot
    throw new Divergence('plan.start has a touch route', 'episodeRow|block|save', Object.keys(start), { gap: Number.isInteger(start.map) ? 'start-map (a cold hub has no production entry except its mission row)' : 'start-kind' });
  }

  // ---- quiet / drain ----------------------------------------------------------------
  /** Wait until no wait + no popup holds and the published state stopped changing. */
  async function awaitQuiet(o = {}) {
    const quietMs = (o.quietMs ?? 420) * TK_SLOW; // [TXF] guest frames at 30 fps
    const budget = o.budgetMs ?? 25000;
    const t0 = Date.now();
    let lastKey = null;
    let since = 0;
    for (;;) {
      const ds = await dsOf();
      const waits = waitsOf(ds);
      const busy = waits.length > 0 || popupOf(ds) || String(ds.rop6ItemPop || '') !== '' && waits.includes('itempop');
      if (busy) return { quiet: false, ds, waits };
      const key = stateKey(ds);
      const now = Date.now();
      if (fieldTransitionPending(ds)) lastKey = null;
      else if (key !== lastKey) { lastKey = key; since = now; } else if (now - since >= (statusOf(ds) === 'done' ? quietMs * 0.6 : quietMs * 1.6)) return { quiet: true, ds, waits };
      if (now - t0 > budget) return { quiet: false, ds, waits, timeout: true };
      await sleep(60);
    }
  }

  async function strikePopup(ds) {
    let hits = parseHits(ds.rop6PopupHits).filter((h) => h.w > 0);
    if (!hits.length) {
      // [FGR] F-FGR6: the button rects publish only ON an overlay tap — a first tap that hits dead space
      // publishes them but closes nothing. Tap once to publish, then strike the real twin (like a player
      // who taps the popup, sees the buttons, and presses OK).
      await tap(640, 384, { settle: 300 });
      ds = await dsOf();
      if (!popupOf(ds)) return; // the modal cleared itself (a hint timeout, not a wait)
      hits = parseHits(ds.rop6PopupHits).filter((h) => h.w > 0);
    }
    const ok = hits.find((h) => /ok|confirm/i.test(h.name)) || hits[0];
    if (ok) return tap(ok.x + (ok.w >> 1), ok.y + (ok.h >> 1), { settle: 330 });
    return tap(640, 384, { settle: 300 });
  }

  /** [TXF] THE TIMING QTE IS JUDGED AT THE TOUCH-DOWN (TQ1: QTEElementTiming::__ResultCheck @0x1fbc9c reads
   *  cflInputSingleTouchParser::BeenTouchDown @0x27b844 = vtbl+0x5c of cflInput[+0x80]; the page feeds the press at
   *  pointerdown, rop6TqDown, and spends the lift). [PG6-30] frames 1..9 are the 9-cut appear phase, which
   *  ignores input before phase 1 — the poll ignores frames < 10 (the `frm >= 10` guard, as in rop6-tq-cases),
   *  and the down then enters the 30-frame ResultCommon hold (its verdict lands ~30 ticks later; winQte waits
   *  for it). So the finger goes DOWN at the chosen moment and lifts at once (a
   *  tap). The moment is read off the DRAWN widget (`rop6TqTiming`: window x/w, marker x/dir/step, inw), polled in the
   *  page on every animation frame; the poll keeps its state in its own closure (nothing is written into the page):
   *   'win'  = a fresh window-ENTRY edge (inw 0 -> 1 seen by this poll; a poll that starts inside waits for the next
   *            entry), preferring an entry whose next tick still lies inside the window (a run of >= 2 ticks = >= 66 ms at
   *            the guest's 30 fps) for up to `passes` entries, then the next entry;
   *   'lose' = outside the window and moving AWAY from it by >= 2 steps (the longest time before it can come back).
   *  Resolves {ok, raw, entries, twoTick} or {ok:false, why, raw} (timeout / navigation / no live timing QTE). */
  async function timingMoment(want, o = {}) {
    return page.evaluate(({ w, passes, timeoutMs }) => new Promise((resolve) => {
      const c = document.getElementById('game');
      const t0 = performance.now();
      let sawOutside = false;
      let entries = 0;
      const frame = () => {
        const raw = String((c && c.dataset.rop6TqTiming) || '');
        const live = String((c && c.dataset.rop6Verdict) || '') === 'qte:timing:0';
        const m = /^x0:(-?\d+):bar:(-?\d+):win:(-?\d+),(\d+):mk:(-?\d+):dir:(-?1):step:(\d+):inw:([01]):art:(\d+):stand:(\d+):draws:(\d+):frm:(\d+)$/.exec(raw);
        if (live && m && +m[12] >= 10) { // PG6-30: 9-cut appear phase (frames 1..9) ignores input before phase 1
          const winX = +m[3]; const winW = +m[4]; const mk = +m[5]; const dir = +m[6]; const step = +m[7]; const inw = m[8] === '1';
          if (w === 'win') {
            if (!inw) sawOutside = true;
            else if (sawOutside) {
              sawOutside = false;
              entries += 1;
              const next = mk + dir * step;
              const twoTick = next >= winX && next <= winX + winW;
              if (twoTick || entries > passes) { resolve({ ok: true, raw, entries, twoTick }); return; }
            }
          } else if (!inw && (dir === -1 ? mk <= winX - 2 * step : mk >= winX + winW + 2 * step)) { resolve({ ok: true, raw, entries: 0, twoTick: null }); return; }
        }
        if (performance.now() - t0 > timeoutMs) { resolve({ ok: false, why: live ? 'timeout' : 'no live timing QTE', raw }); return; }
        requestAnimationFrame(frame);
      };
      frame();
    }), { w: want, passes: o.passes ?? 3, timeoutMs: o.timeoutMs ?? 30000 }).catch((e) => ({ ok: false, why: `navigation: ${String(e && e.message ? e.message : e).slice(0, 80)}`, raw: '' }));
  }
  /** [TXF] One timing tap: the finger goes down at the timingMoment and lifts at once; returns the page's OWN judged
   *  record of that down (rop6TqPress, written by rop6TqDown: the model state the down met + its verdict). [PG6-30]
   *  the synchronous record's verdict is null (the down enters the 30f ResultCommon hold; winQte waits for the
   *  `verdict:qte:` fire and fills it in — `cross0` here is the baseline that fire is told from). The point
   *  is position-free (the judge passes NULL,NULL @0x1fbca4): (640,560), clear of the HUD twins and the talk cells. */
  async function timingTap(want) {
    const ds0 = await dsOf();
    const n0 = (parseTqPress(ds0.rop6TqPress) || { n: 0 }).n;
    const cross0 = crossOf(ds0).length; // [PG6-30] baseline for the verdict:qte: fire that ends the 30f hold
    const pt = await clientPoint(640, 560);
    if (pt.top !== 'game') throw new Divergence('tap lands on the canvas', 'game', pt.top, { dx: 640, dy: 560 });
    if (mode === 'mouse') await page.mouse.move(pt.x, pt.y); // pre-positioned: only the down+up wait for the moment
    const mo = await timingMoment(want);
    if (!mo.ok) throw new Divergence(`the drawn timing widget reaches the ${want} moment`, want === 'win' ? 'a window-entry edge' : 'outside, moving away', `${mo.why} ${String(mo.raw || '').slice(0, 120)}`, { gap: 'timing-moment' });
    logInput('tap', 640, 560);
    if (mode === 'touch') {
      const cdp = await cdpSession();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await page.mouse.down(); await page.mouse.up(); }
    st.stats.taps += 1;
    const press = await poll(async () => {
      const p = parseTqPress((await dsOf()).rop6TqPress);
      return p && p.n > n0 ? { ok: true, value: p } : { ok: false, detail: `rop6TqPress n<=${n0}` };
    }, 8000, 'the page judged the timing down (rop6TqPress)', 40);
    await sleep(250);
    // [TXF] guest ticks from the drawn moment (the model frame `frm:` of the widget the poll resolved on) to the judged down
    // (the model frame the page recorded at pointerdown): 0 = the down met the very tick the entry edge was drawn on
    const frmAt = /:frm:(\d+)$/.exec(String(mo.raw || ''));
    const afterTicks = frmAt ? press.frames - Number(frmAt[1]) : null;
    return { want, moment: mo.raw, entries: mo.entries, twoTick: mo.twoTick, press, afterTicks, cross0 };
  }
  /** [p6-INT5] H-QX-TXF item 2 (exact handoff text, QX1 §10): the release hold is a STILL
   *  finger inside the published circle, lifted once the element leaves CURRENT. Since QX the page
   *  judges the finger AS IT HAPPENS (per-tick IsTouchPressed polling); the old alternating-move hold
   *  assumed the pointerup replay (F10, retired). Returns {endedBeforeLift:false}: the lift always
   *  follows the CURRENT exit, so this finger won it — never the stale held point (F6, retired with
   *  H-TQ1: boot.js qteTouch clears `held` on every lift). */
  async function holdRelease(firstFill) {
    const f0 = firstFill ?? qxFillOf((await dsOf()).rop6QteFill);
    const pa = await clientPoint(f0 ? f0.x : 640, f0 ? f0.y : 384);
    logInput('hold', f0 ? f0.x : 640, f0 ? f0.y : 384);
    const cdp = mode === 'touch' ? await cdpSession() : null;
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pa.x, y: pa.y, id: 1 }] });
    else { await page.mouse.move(pa.x, pa.y); await page.mouse.down(); }
    const t0 = Date.now();
    while (Date.now() - t0 < 20000 * TK_SLOW) {
      const f = qxFillOf((await dsOf()).rop6QteFill);
      if (!f || f.state === 'success' || f.state === 'fail') break;
      await sleep(60);
    }
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
    st.stats.drags += 1;
    await sleep(150);
    return { endedBeforeLift: false };
  }
  function liveQte(ds) {
    return waitsOf(ds).includes('qte') && /^qte:[A-Za-z]+:0$/.test(String(ds.rop6Verdict || ''));
  }
  /** Valid current release fill from a frame or null */
  function currentReleaseFill(ds) {
    const fill = qxFillOf(ds && ds.rop6QteFill);
    return fill && fill.kind === 'release' && fill.state === 'current' && Number.isFinite(fill.x) && Number.isFinite(fill.y) ? fill : null;
  }
  /** Ready win gesture frame for tab or release */
  function readyQteGesture(ds) {
    if (!ds || !liveQte(ds)) return null;
    const q = qteOf(ds);
    if (!q || q.verdict !== 0 || q.phase !== 1) return null;
    const kind = String(q.kind).toLowerCase();
    if (kind === 'tab' || kind === 'tabrush') return qtNodesOf(ds.rop6QteNodes).some((r) => r.state === 'current') ? q : null;
    if (kind !== 'release' || q.rate === null || !currentReleaseFill(ds)) return null;
    return q;
  }

  /** [p6-TXF4] Win a tab/tabRush QTE by the device rule (QT1-tabrush.md §3): a ring at x%,y% of
   *  the view, radius 75 (movs r2,#0x4b @0x1f8148); a touch-DOWN inside the CURRENT ring wins, APPEAR
   *  ignores touches, the frame timeout loses. The page publishes every live ring (rop6QteNodes, DESIGN
   *  units); the finger waits out APPEAR and presses the first CURRENT ring's centre by real touch (real
   *  mouse on the desktop profile, through the CSS-rect tap()), re-reading the list every cycle so each
   *  node of a chain is struck at its own position. The old burst tapped the legacy cx/cy — the first
   *  LIVE ring, usually a success-animating corpse at the wrong position — and lost all 7 shipped chains
   *  (gate-20261002-110051-ekji0). Frame-gating is QT/QX-style per-frame published-state pacing (seam
   *  83ff3c5e tabRingTarget, QX hands): every down is proven read-back (rop6QteTouch = down:x,y, written
   *  at pointerdown; the lift writes nothing when the down was fed) with NO dataset write. When no ring
   *  is appearing or current the gesture does NOT stop: a chain's spawn gap (the next node spawns within
   *  ~a frame of the last live ring's end by the empty-list rule) looks exactly like the last node's
   *  success/fail motion before the verdict, so the loop keeps polling — the liveQte check ends it when
   *  the park releases, the budget stays loud when stuck. (Exiting on quiet lost the 4-5-node chains:
   *  census run-20261002-142522.) A node the finger never strikes times out into LOSE — never hidden,
   *  never retried. */
  async function tapTabFamily(first) {
    const t0 = Date.now();
    const budgetMs = 90000 * TK_SLOW;
    const seen = new Set();
    let taps = 0, proven = 0, lastTap = null;
    // Check the verdict and choose the ring on the same frame. An extra
    // round trip here could outlive the current ring on short tab windows.
    for (let ds = first; liveQte(ds); ds = await dsOf()) {
      if (Date.now() - t0 > budgetMs) throw new Divergence('a tab/tabRush QTE resolves (its frame timeout loses what the finger never strikes)', 'the park releases', `still parked after ${taps} taps on rings ${[...seen].sort((a, b) => a - b).join(',') || 'none'}`, { gap: 'tab-family-stuck' });
      if (lastTap) { // the previous tap's down-proof rides this read (no extra evaluate, no dataset write)
        const m = /^down:(-?\d+),(-?\d+)$/.exec(String(ds.rop6QteTouch || ''));
        if (m && Math.abs(+m[1] - lastTap[0]) <= 3 && Math.abs(+m[2] - lastTap[1]) <= 3) proven += 1;
        lastTap = null;
      }
      const rings = qtNodesOf(ds.rop6QteNodes);
      for (const r of rings) seen.add(r.tag);
      const cur = rings.find((r) => r.state === 'current');
      if (cur) {
        await tap(cur.x, cur.y, { settle: 0 });
        taps += 1;
        lastTap = [cur.x, cur.y];
        continue;
      }
      // the first ring has not spawned yet (plan() is [] on frame 0), or APPEAR ignores touches: wait it out
      if (seen.size === 0 || rings.some((r) => r.state === 'appear')) { await sleep(30); continue; }
      // no ring is appearing or current: a chain's spawn gap or the last motion before the verdict —
      // both resolve on their own, so keep polling (the liveQte check above ends the gesture)
      await sleep(50);
      continue;
    }
    note(`tab/tabRush: ${taps} ring taps, ${proven} downs proven at the finger, rings ${[...seen].sort((a, b) => a - b).join(',') || 'none'}`);
    return { finger: taps > 0 };
  }
  /** Win the live QTE by the gesture its kind asks for (one round; callers loop). */
  async function qteGesture(q, go = {}) {
    st.stats.qteGestures += 1;
    const kind = String(q.kind).toLowerCase();
    // Single-read rule a ready frame is used exactly as read with no wait since that read
    if (go.readyFrame && !go.lose && (kind === 'tab' || kind === 'tabrush')) return tapTabFamily(go.readyFrame);
    if (go.readyFrame && !go.lose && !go.staleFilling && kind === 'release') {
      const fill = currentReleaseFill(go.readyFrame);
      if (fill) {
        const hr = await holdRelease(fill);
        return { finger: true, endedBeforeLift: hr.endedBeforeLift };
      }
    }
    // rop6QteLive centres use backing pixels. The timer-family fill
    // publishes its own centre in design coordinates.
    const dims = await readOracle();
    const dw = dims.cw;
    const dh = dims.ch;
    const cx = Number.isFinite(q.cx) && dw > 0 ? (q.cx * DESIGN.w) / dw : 640;
    const cy = Number.isFinite(q.cy) && dh > 0 ? (q.cy * DESIGN.h) / dh : 384;
    const stillQte = async () => liveQte(await dsOf());
    if (go.lose) {
      // [p6-INT5] H-QX-TXF item 4 (QX1 §10): rush / release / slide HAVE a lose leg since QX — real touches
      // that do not satisfy the rule, then the THEATER timer LOSES the element. Only tabRush keeps the
      // `qte-lose-none` refusal (no shipped spec carries a miss budget). Timing/tab legs unchanged.
      if (kind === 'timing') return { finger: true, timing: await timingTap('lose') };
      if (kind === 'tab') {
        // the top-right corner: far outside the circle, clear of the HUD twins (top-left) and the talk cells (bottom)
        for (let b = 0; b < 12 && await stillQte(); b += 1) await tap(1240, 40, { settle: 120 });
        await sleep(200);
        return { finger: true };
      }
      if (kind === 'rush') { // taps far from the circle until the clock runs out (Timer FAIL @0x1f7e96)
        for (let b = 0; b < 400 && await stillQte(); b += 1) await tap(1180, 120, { settle: 60 });
        return { finger: true };
      }
      if (kind === 'release') { // a finger held OUTSIDE the circle: no fill, the clock runs
        const po = await clientPoint(1180, 650);
        const cdp = await cdpSession();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: po.x, y: po.y, id: 1 }] });
        while (await stillQte()) { const f = qxFillOf((await dsOf()).rop6QteFill); if (!f || f.state !== 'current') break; await sleep(80); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        return { finger: true };
      }
      if (kind === 'slide') { await drag(440, 384, 840, 384, 10, { settle: 400 }); return { finger: true }; } // strikes no node; the timer loses it
      throw new Divergence('a tabRush QTE has a lose leg in the port model', 'lose gesture', 'tabRush: no shipped spec carries a miss budget (qte.js budgetOf = 0)', { gap: 'qte-lose-none' });
    }
    if (kind === 'slide') {
      // [p6-INT5] H-QX-TXF item 3 (exact handoff text, QX1 §10): down on the first published node, drag to the
      // next once the page shows the previous one struck (the device wins a slide by touching its checkpoint
      // NODES in key order, 3x3 grid @0x85c4f8, r = 110, @0x2007d4; the old straight drag struck no node of any
      // key under the QX-strict model). Mouse branch added: the desktop QTE case traces by mouse.
      const s0 = qxSlideOf((await dsOf()).rop6QteSlide);
      if (!s0 || !s0.chain.length) throw new Divergence('the slide publishes its checkpoints', 'rop6QteSlide', 'none', { gap: 'slide-nodes' });
      const pts = [];
      for (const p of s0.chain) pts.push(await clientPoint(p.x, p.y));
      if (mode === 'touch') {
        const cdp = await cdpSession();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0].x, y: pts[0].y, id: 1 }] });
        for (let k = 0; k < pts.length;) {
          const s = await poll(async () => { const v = qxSlideOf((await dsOf()).rop6QteSlide); return v && v.struck > k ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, 8000 * TK_SLOW, `slide node ${k + 1} struck`, 25);
          k = s.struck;
          if (k < pts.length) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pts[k].x, y: pts[k].y, id: 1 }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(pts[0].x, pts[0].y);
        await page.mouse.down();
        for (let k = 0; k < pts.length;) {
          const s = await poll(async () => { const v = qxSlideOf((await dsOf()).rop6QteSlide); return v && v.struck > k ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, 8000 * TK_SLOW, `slide node ${k + 1} struck`, 25);
          k = s.struck;
          if (k < pts.length) await page.mouse.move(pts[k].x, pts[k].y);
        }
        await page.mouse.up();
      }
      st.stats.drags += 1;
    } else if (kind === 'release') {
      // [p6-INT5] H-QX-TXF: a STILL finger inside the published circle (holdRelease), lifted once the element
      // leaves CURRENT — the page polls IsTouchPressed every guest tick (QTEElementRelease::__UpdateProc_Current
      // @0x1f800e-@0x1f801e), so the hold fills AS IT HAPPENS. A hold that outlived the QTE would end as a stray
      // tap on the text the verdict band shows.
      if (go.staleFilling) {
        // F6 (retired by QX; kept as the tripwire's patient leg): a stale held point filling this one would make
        // a second finger end as a stray tap on the text the verdict band shows. Give it time; gesture only if it stalls.
        const t0 = Date.now();
        while (Date.now() - t0 < 4000) {
          const d = await dsOf();
          if (!waitsOf(d).includes('qte') || !/^qte:[A-Za-z]+:0$/.test(String(d.rop6Verdict || ''))) return { finger: false, selfFilled: true };
          await sleep(40);
        }
      }
      // Reuse this gesture's live frame. The shortest hold starts with
      // only ten ticks, so an extra browser round trip can cost the press.
      const hr = await holdRelease(go.staleFilling ? null : qxFillOf(dims.ds.rop6QteFill));
      // endedBeforeLift is always false now (the still finger wins it); the F6 backstop in winQte stays as a tripwire.
      return { finger: true, endedBeforeLift: hr.endedBeforeLift };
    } else if (kind === 'timing') {
      // [TXF] a device-true tap: the finger goes DOWN at the window-entry edge and lifts at once (judged at the down, TQ)
      return { finger: true, timing: await timingTap('win') };
    } else if (kind === 'rush') {
      // Keep a continuous cadence over successive bursts (372056 needs
      // eighteen real taps). Stop as soon as the fill exits CURRENT.
      for (let b = 0; b < 6; b += 1) {
        const fill = qxFillOf((await dsOf()).rop6QteFill);
        if (fill?.kind !== 'rush' || fill.state !== 'current') break;
        await tap(fill.x, fill.y, { settle: 60 });
      }
    } else if (kind === 'tab' || kind === 'tabrush') {
      // [p6-TXF4] the published CURRENT ring's centre, one node per poll cycle (tapTabFamily); the legacy
      // cx/cy burst is gone (it tapped the first LIVE ring and lost every multi-node chain)
      return tapTabFamily(dims.ds);
    } else {
      await tap(cx, cy, { settle: 350 });
    }
    return { finger: true };
  }
  async function qteLiveWait(ms = 2500) {
    // a press before the widget lands burns a tab's budget: wait for phase 1 (current) when published
    const t0 = Date.now();
    for (;;) {
      const ds = await dsOf();
      const q = qteOf(ds);
      if (!q) return null;
      if (q.phase === null || q.phase >= 1) return { q, ds };
      if (Date.now() - t0 > ms) return { q, ds };
      await sleep(q.kind === 'release' || q.kind === 'tab' ? 20 : 80);
    }
  }
  /** [TXF3] V2-TXF MF1: the release rate-settle wait. A release QTE's first live frame is
   *  `ph1:bar0:rnull:frm1:h0` (phase 1 but the widget has not landed: rate null); the stale held point's
   *  fill starts on the NEXT frame (`bar6:r6.2:frm2:h1`, ~35 ms later). A first look on frame 1 that only
   *  tests `bar > 0` misses F6, and the stale point then wins the QTE by itself while the finger is still
   *  down (F10: the gesture reaches the model only at the lift). So an untouched release QTE waits here,
   *  bounded (~1 s x TK_SLOW), until the published rate is non-null (the widget has landed). Returns
   *  {q, ended}: `ended` when the QTE resolved or vanished mid-wait with no finger down (an untouched
   *  release QTE has no timer and no drain-win in the port model, so only the stale held point can have
   *  ended it: still F6). */
  async function qteRateSettle() {
    const t0 = Date.now();
    let last = null;
    for (;;) {
      const ds = await dsOf();
      const q = qteOf(ds);
      if (!q || q.verdict !== 0 || !waitsOf(ds).includes('qte')) return { q: q || last, ended: true };
      last = q;
      if (q.rate !== null) return { q, ended: false };
      if (Date.now() - t0 > 1000 * TK_SLOW) return { q, ended: false };
      await sleep(30);
    }
  }
  /** Play the live QTE with its kind's gesture until the park releases. Returns {won, seen, f6, timing}: `f6` (null unless
   *  the port's stale held point pre-filled a release QTE, TX1 F6) = {prefill %, finger: whether ANY executor finger touched
   *  it}; such a QTE is a port artefact, not a gesture win. `timing` = the page's own judged record of the timing down. A
   *  timing down whose verdict contradicts the wanted outcome stops by name (`timing-latency-miss` when the down met the
   *  marker outside the window): never a silent loss carried into the next step. [PG6-30] the timing down's own
   *  verdict lands ~30 ticks after the down (the ResultCommon hold): the synchronous press is validated as
   *  phase 1 + the wanted window state, then this waits for the fresh `verdict:qte:` cross fire (or the settled
   *  play/verdict state) and fills the press verdict in — for the partial drain caller and the desktop mouse
   *  path alike (the mouse down writes the same rop6TqPress record). */
  async function winQte(o = {}, initialFrame = null) {
    const seen = [];
    let f6 = null;
    let fingers = 0;
    let timing = null;
    let pendingFrame = initialFrame;
    // [p6-INT5] QX x TXF: QX's THEATER slide chain resolves ~40+ frames after the gesture (resultH + the 29-frame
    // success hold + banner-end), outlasting 30 fast rounds (~3 s wall). Same proof (the gesture wins and the park
    // releases): the gesture count binds gestures only, and a resolved-but-parked QTE settles on the wall (the
    // sleep-250 leg) up to 60 s instead of burning gestures. Partial callers (the drain) keep gesture-and-go.
    const t0 = Date.now();
    let gestures = 0;
    let sips = 0;
    for (;;) {
      const ds = pendingFrame || (await dsOf());
      pendingFrame = null;
      if (!waitsOf(ds).includes('qte')) break;
      const ready = !o.lose ? readyQteGesture(ds) : null;
      const live = ready ? null : await qteLiveWait();
      let q = ready || live?.q || qteOf(ds);
      let gestureFrame = ready ? ds : (!o.lose && live && readyQteGesture(live.ds)) ? live.ds : null;
      if (!q) { sips += 1; if (sips > 40) break; await sleep(120); continue; }
      // Resolved, or success/fail-animating with the verdict still unwritten (QX's frame-faithful holds: the slide's
      // resultH + 29-frame hold + banner-end, the Timer family's 25-cut animation): the gesture is done, the park
      // releases by itself — settle on the wall instead of burning gestures. Partial callers keep gesture-and-go.
      if (q.verdict !== 0 || (q.phase !== null && q.phase >= 2)) {
        if (o.partial || Date.now() - t0 > 60000) break;
        await sleep(250); continue;
      }
      if (gestures >= (o.maxRounds ?? 30)) break;
      const firstGesture = gestures === 0;
      gestures += 1;
      if (o.kind && String(o.kind).toLowerCase() !== String(q.kind).toLowerCase()) throw new Divergence('live QTE kind', o.kind, q.kind, { block: ds.rop6Block });
      if (!seen.includes(q.kind)) seen.push(q.kind);
      // [TXF3] V2-TXF MF1: settle an untouched release QTE past its first live frame before testing for a
      // stale fill; a look on frame 1 (bar 0, rate null) missed F6 twice (lane 9pxym case (b) step 9, 7nu5u boot 2)
      let settledEnded = false;
      if (firstGesture && !o.touched && String(q.kind).toLowerCase() === 'release' && q.rate === null) {
        const s = await qteRateSettle();
        gestureFrame = null;
        if (s.q) q = s.q;
        settledEnded = s.ended;
      }
      const stale = firstGesture && !o.touched && String(q.kind).toLowerCase() === 'release'
        && (settledEnded || (q.bar ?? 0) > 0 || q.holding);
      if (stale) {
        // the bar of a fresh QTE is 0 and only drains, and nothing holds it: > 0 or holding before any
        // finger = a STALE held point filling it (F6); so is a QTE that ended during the settle wait untouched.
        // [p6-INT5] QX retired the mechanism (H-TQ1: boot.js qteTouch clears `held` on every lift), so this
        // detector is now a regression tripwire: any mark it records fails the replay lane's F6 assertions.
        const pre = settledEnded ? (q ? (q.bar ?? null) : null) : q.bar;
        st.notes.push(`release QTE pre-filled to ${pre}% before any gesture: a stale held point (F6)`);
        note(`release QTE pre-filled to ${pre}% before any gesture (stale held point, F6)`);
        if (o.staleOut) o.staleOut.stale = pre;
        f6 = { prefill: pre, finger: false, block: ds.rop6Block };
      }
      const g = await qteGesture(q, { lose: o.lose === true, staleFilling: stale, readyFrame: gestureFrame });
      if (g && g.finger) fingers += 1;
      // [TXF3] V2-TXF MF1 (the backstop): an untouched release QTE that ended while the finger was still
      // down was won by the stale held point (F10), even if the first look somehow missed it: mark it (a
      // finger WAS down, honestly). The rate settle above should catch every such fill first.
      if (!stale && !f6 && firstGesture && !o.touched && String(q.kind).toLowerCase() === 'release' && g && g.endedBeforeLift) {
        st.notes.push('release QTE ended while the executor finger was still down: the stale held point won it (F6 backstop)');
        note('release QTE ended while the finger was still down (stale held point, F6 backstop)');
        f6 = { prefill: q.bar ?? null, finger: true, wonBeforeLift: true, block: ds.rop6Block };
      }
      if (g && g.timing) {
        timing = g.timing;
        const p = g.timing.press;
        const wantV = o.lose === true ? 2 : 1;
        if (p) {
          // [PG6-30] the synchronous press contract: phase 1 (past the 9-cut appear) and the window state at
          // the down. The verdict itself lands ~30 ticks later (the ResultCommon hold), leaving the sync
          // record's verdict null with verdicts [] — wait that out below instead of failing as unjudged.
          if (p.phase !== 1) {
            throw new Divergence('the timing down meets active phase 1 (past the 9-cut appear, TQ)', 'phase 1',
              `phase ${p.phase} (down met inw${p.inw ? 1 : 0}, pos ${p.pos}, tick ${p.tick})`,
              { gap: 'timing-appear-phase', press: p, moment: g.timing.moment, entries: g.timing.entries, twoTick: g.timing.twoTick, afterTicks: g.timing.afterTicks });
          }
          if (p.verdict == null) {
            const cross0 = Number.isInteger(g.timing.cross0) ? g.timing.cross0 : crossOf(await dsOf()).length;
            let res;
            try {
              res = await poll(async () => {
                const d = await dsOf();
                const fresh = crossOf(d).slice(cross0).find((e) => /^verdict:qte:/.test(e)) || null;
                const q2 = qteOf(d);
                const settled = !waitsOf(d).includes('qte') || (q2 && q2.verdict !== 0);
                return fresh || settled
                  ? { ok: true, value: { fire: fresh, tick: Number(d.rop6TqTick) || null } }
                  : { ok: false, detail: `verdict=${d.rop6Verdict || '-'} waits=${d.rop6Waits || '-'} cross=${String(d.rop6Cross || '').split('>').slice(-3).join('>')}` };
              }, 60000, 'the timing verdict lands after the 30f ResultCommon hold');
            } catch (e) {
              if (e instanceof Divergence) {
                throw new Divergence('the timing down is judged after the 30f ResultCommon hold (PG6-30)', `verdict ${wantV}`,
                  `verdict null unresolved (down met inw${p.inw ? 1 : 0}, pos ${p.pos}, tick ${p.tick})`,
                  { gap: 'timing-unjudged', press: p, moment: g.timing.moment, entries: g.timing.entries, twoTick: g.timing.twoTick, afterTicks: g.timing.afterTicks });
              }
              throw e;
            }
            // the down's window state is the judged outcome (phase 1: inw -> win, else lose); a fresh cross
            // fire also carries its scp (fired % 1000, the tq shape).
            p.verdict = p.inw ? 1 : 2;
            if (res.fire) {
              const fired = Number(String(res.fire).split(':')[2]);
              if (Number.isFinite(fired)) p.scp = fired % 1000;
            }
            timing.verdictFire = res.fire;
            timing.verdictTick = res.tick;
          }
          if (p.inw !== (wantV === 1)) {
            throw new Divergence(`the timing down ${o.lose === true ? 'misses' : 'meets'} the window (judged at the touch-down, TQ)`, `verdict ${wantV}`,
              `verdict ${p.verdict} (down met inw${p.inw ? 1 : 0}, pos ${p.pos}, tick ${p.tick})`,
              { gap: 'timing-latency-miss', press: p, moment: g.timing.moment, entries: g.timing.entries, twoTick: g.timing.twoTick, afterTicks: g.timing.afterTicks });
          }
          if (p.verdict !== wantV) {
            throw new Divergence(`the timing down ${o.lose === true ? 'misses' : 'meets'} the window (judged at the touch-down, TQ)`, `verdict ${wantV}`,
              `verdict ${p.verdict} (down met inw${p.inw ? 1 : 0}, pos ${p.pos}, tick ${p.tick})`,
              { gap: 'timing-judge', press: p, moment: g.timing.moment, entries: g.timing.entries, twoTick: g.timing.twoTick, afterTicks: g.timing.afterTicks });
          }
        }
      }
    }
    if (f6) {
      f6.finger = fingers > 0;
      st.f6Log.push({ step: st.curStep, kind: 'release', ...f6 }); // [TXF] every F6-assisted QTE of the run, whichever leg met it
    }
    const ds = await dsOf();
    const parked = waitsOf(ds).includes('qte');
    if (parked && !o.partial) throw new Divergence('QTE won by the gesture', 'qte released', `still parked (${ds.rop6Verdict})`, { seen });
    return { won: !parked, seen, parked, f6, timing };
  }

  /**
   * The generic PP drainFrontier as a reusable function: tap through text, popups
   * (strike the live dismiss rect), itempop, choices (row `choiceRow`, default 0),
   * QTEs (by gesture) until NOTHING waits and the state stopped moving.
   * It never taps blind into a verdict it cannot play: a minigame/talent park
   * stops the drain (`parked`); `stopAt` adds choice/qte stops for plan steps
   * that consume those waits themselves.
   * @returns {{quiet:boolean, parked:string|null, taps:number, qte:string[], answers:string[], ds:object}}
   */
  async function drain(o = {}) {
    const choiceRow = o.choiceRow ?? 0;
    const stopAt = o.stopAt || {};
    const out = { quiet: false, parked: null, taps: 0, qte: [], answers: [], ds: null, f6: [] };
    const t0 = Date.now();
    let motionSince = 0;
    let qteKey = null; // [TXF] the QTE this drain already touched: its own partial fill is not a stale held point (F6)
    const maxTaps = o.maxTaps ?? o.maxSteps ?? 400;
    for (let n = 0; n < 4000 && out.taps <= maxTaps; n += 1) {
      const ds = await dsOf();
      out.ds = ds;
      if (await dismissIngameGuide(ds) > 0) continue;
      const waits = waitsOf(ds);
      const pop = popupOf(ds);
      if (waits.length === 0 && !pop) {
        const qz = await awaitQuiet({ quietMs: o.quietMs });
        out.ds = qz.ds;
        if (qz.quiet) { out.quiet = true; return out; }
        if (qz.timeout) return out;
        if (stopAt.qte && qz.waits.length === 1 && !popupOf(qz.ds) && readyQteGesture(qz.ds)) { out.parked = 'qte'; return out; }
        continue; // a wait appeared during the quiet window
      }
      if (waits.includes('minigame')) { out.parked = 'minigame'; return out; }
      if (waits.includes('talent')) { out.parked = 'talent'; return out; }
      if (pop) { await strikePopup(ds); out.taps += 1; motionSince = 0; continue; }
      // Just after the form closes a stale itempop wait can remain published.
      // Poll without tapping while the popup is not in its ready hold state so no press falls through to the field.
      if (waits.includes('itempop') && !itemPopReady(ds)) {
        await sleep(100);
        if (Date.now() - t0 > (o.budgetMs ?? 120000)) return out;
        continue;
      }
      if (waits.includes('choice')) {
        if (stopAt.choice) { out.parked = 'choice'; return out; }
        const rows = parseHits(ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
        if (rows.length === 0) { await sleep(120); continue; }
        const pick = rows[choiceRow] || rows[0];
        out.answers.push(`${pick.name}@${ds.rop6Block}`);
        await tap(clamp(pick.x + (pick.w >> 1), 8, 1272), pick.y + (pick.h >> 1), { settle: 380 });
        out.taps += 1;
        continue;
      }
      if (waits.includes('qte')) {
        if (stopAt.qte) { out.parked = 'qte'; return out; }
        const q = qteOf(ds);
        const key = q ? `${q.kind}@${ds.rop6Block}@${crossOf(ds).length}` : null;
        const wq = await winQte({ maxRounds: 1, partial: true, touched: key !== null && key === qteKey });
        qteKey = key;
        // [TXF] the drain's QTEs are marked like plan steps: F6 assistance (prefill, finger) and the judged timing down
        if (q) out.qte.push(`${q.kind}@${ds.rop6Block}${wq.f6 ? `{F6 prefill ${wq.f6.prefill}%, ${wq.f6.finger ? 'finger used' : 'no finger'}}` : ''}${wq.timing && wq.timing.press ? `{down inw${wq.timing.press.inw ? 1 : 0} v${wq.timing.press.verdict} +${wq.timing.afterTicks}t}` : ''}`);
        if (wq.f6) out.f6.push({ kind: q ? q.kind : null, block: ds.rop6Block, ...wq.f6 });
        out.taps += 1;
        continue;
      }
      if (waits.some((w) => TAP_WAITS.includes(w))) {
        await tap(640, 384, { settle: o.textSettle ?? (waits.includes('text') ? 80 : 140) });
        out.taps += 1;
        motionSince = 0;
        continue;
      }
      // host-driven motion park: it resolves by itself; a tap only feeds it
      if (motionSince === 0) motionSince = Date.now();
      if (Date.now() - motionSince > 4000 * TK_SLOW) { await tap(640, 384, { settle: 200 }); out.taps += 1; motionSince = Date.now(); } else await sleep(100);
      if (Date.now() - t0 > (o.budgetMs ?? 120000)) return out;
    }
    return out;
  }

  // ---- field targeting ------------------------------------------------------------------
  /** Safe frontier poke: a tap that hits no object and no HUD twin (publishes the
   *  live cast + HUD rects + camera; a miss re-shows the map's first script, which
   *  the drain then settles). */
  async function poke() {
    st.stats.pokes += 1;
    const ds = await dsOf();
    const mp = mapOf(ds);
    const model = mp ? await fieldModel(mp.map) : null;
    const cast = st.castValid ? castOf(ds) : new Map();
    const cam = st.cam;
    // Keep the whole quantized touch clear of the published cast and static collision model.
    // NEVER a blind fallback onto an owned point (map 6's uid9 trigger spans the whole top strip): no free point = a named refusal
    const cands = [[640, 30], [640, 738], [1240, 384], [30, 384], [640, 384], [1240, 738], [1240, 30]];
    for (let gy = 40; gy <= 728; gy += 64) for (let gx = 40; gx <= 1240; gx += 80) cands.push([gx, gy]);
    const offsets = [-6, 0, 6]; // CSS rounding on a 390 px phone with a 1280 px design surface
    const pad = 15 + 6; // native trigger padding plus rounding
    let pick = null;
    for (const [px, py] of cands) {
      if (inRect(px, py, HUD_ZONE) || inRect(px, py, HUD_ZONE_RIGHT)) continue;
      const fx = px + cam[0];
      const fy = py + cam[1];
      // On map 23 (640,384) is clear but (641,384) opens uid 15.
      if (offsets.some((dx) => offsets.some((dy) => modelHit(model, fx + dx, fy + dy)))) continue;
      let covered = false;
      for (const r of cast.values()) if (!r.hidden && fx >= r.x - pad && fx < r.x + r.w + pad && fy >= r.y - pad && fy < r.y + r.h + pad) { covered = true; break; }
      if (!covered) { pick = [px, py]; break; }
    }
    if (!pick) throw new Divergence('a frontier point no object owns (a poke must fire no object)', 'free point', `map ${mp ? mp.map : '?'} cam ${cam.join(',')}`, { gap: 'no-free-poke-point' });
    const mark = await fireSeq();
    await tap(pick[0], pick[1], { settle: 240 });
    const { fire, ds: after } = await fireAfter(mark);
    const cm = camOf(after);
    if (cm) st.cam = cm;
    if (/^tap:(field|fire|hud)/.test(fire)) st.castValid = true;
    takeCross(after);
    // the point was free by the model: an OBJECT answering it (`tap:field:<script>`) means the model is wrong here and an unplanned
    // script ran; stop instead of carrying on past it
    if (/^tap:field:\d+/.test(fire)) throw new Divergence('a poke fires no object', 'tap:fire:<band> | tap:field:miss', fire, { gap: 'poke-fired-object', at: pick, map: mp ? mp.map : null });
    return after;
  }
  /** The live cast (fresh publish) with every target sprite resident; pokes until it is. */
  async function ensureCast(uids = []) {
    for (let i = 0; i < 7; i += 1) {
      let ds = await dsOf();
      const cast = castOf(ds);
      const pending = uids.length ? uids.some((u) => !cast.has(u) || cast.get(u).pending) : [...cast.values()].some((c) => c.pending);
      if (st.castValid && !pending && cast.size > 0) return { ds, cast };
      ds = await poke();
      const dr = await drain({ quietMs: 300 });
      if (dr.parked) throw new Divergence('cast refresh leaves the frontier quiet', 'quiet', `parked on ${dr.parked}`);
      await sleep(i < 2 ? 200 : 450);
    }
    const ds = await dsOf();
    return { ds, cast: castOf(ds), stale: true };
  }
  /** Choose a tap point for `uid` (screen design px), panning the field so it is on screen. */
  async function choosePoint(uid, o = {}) {
    const ds0 = await dsOf();
    const mp = mapOf(ds0);
    if (!mp) throw new Divergence('a field is shown (rop6Swap)', 'fieldNo:band', ds0.rop6Swap || '');
    const model = await fieldModel(mp.map);
    const cast = st.castValid ? castOf(ds0) : new Map();
    const liveUids = freshLiveUids(ds0, mp.map);
    const staticRects = modelRects(model, uid);
    const obj = model && !model.error ? model.uidObj.get(uid) : null;
    const liveEntry = obj && obj.kind === 'sprite' ? liveUids.get(uid) || null : null;
    const liveSpriteRects = liveEntry
      ? model.field.roP6FieldSpriteAreas({ ...obj, motion: liveEntry.motion, cut: liveEntry.cut }, model.sprites, model.view.zoom).rects
      : [];
    const liveCast = cast.get(uid) || null;
    const liveRects = liveSpriteRects.length
      ? liveSpriteRects
      : (liveCast && !liveCast.pending && !liveCast.hidden && liveCast.w > 0 && liveCast.h > 0 ? [liveCast] : []);
    const liveMoved = liveRects.length > 0
      && (!staticRects.length || !liveRects.some((lr) => staticRects.some((sr) => rectsOverlap(sr, lr))));
    const { staticOccluders, patrollers } = inspectEarlierObjects(model, uid, cast, liveUids);
    const isStaticBlocked = (fx, fy) => staticOccluders.some((r) => hitBandOrRect(model, fx, fy, r));
    // Prefer the solver's live-computed screen hint `o.at` when it is on-screen, lands
    // inside `uid` (live rect or unmoved static rect), and is clear of static & patrolling occluders.
    const hintScreen = (!Array.isArray(o.at) && o.at && Number.isFinite(o.at.x) && Number.isFinite(o.at.y)) ? o.at : null;
    if (hintScreen && screenOk(hintScreen.x, hintScreen.y)) {
      let hx = Math.round(hintScreen.x + st.cam[0]);
      let hy = Math.round(hintScreen.y + st.cam[1]);
      const hostRect = liveRects.find((r) => inRect(hx, hy, r))
        || (!liveMoved ? staticRects.find((r) => inRect(hx, hy, r)) || null : null);
      if (hostRect && !isStaticBlocked(hx, hy) && patrolPointStats(model, patrollers, hx, hy).active.length === 0 && !patrolPointStats(model, patrollers, hx, hy).blocked) {
        const nx = hostRect.w >= 16 ? clamp(hx, hostRect.x + 6, hostRect.x + hostRect.w - 7) : hx;
        const ny = hostRect.h >= 16 ? clamp(hy, hostRect.y + 6, hostRect.y + hostRect.h - 7) : hy;
        if (screenOk(nx - st.cam[0], ny - st.cam[1]) && !isStaticBlocked(nx, ny) && patrolPointStats(model, patrollers, nx, ny).active.length === 0) {
          hx = nx;
          hy = ny;
        }
        return { fx: hx, fy: hy, sx: hx - st.cam[0], sy: hy - st.cam[1], r: 0, cam: st.cam.slice(), map: mp.map, band: mp.band };
      }
    }
    let cands;
    if (Array.isArray(o.at)) {
      cands = [{ x: o.at[0], y: o.at[1], r: 0, d: 0 }]; // [fx,fy] = a field-space override
    } else if (liveMoved) {
      cands = gridCandidatesForRects(liveRects);
    } else {
      cands = modelCandidates(model, uid);
    }
    if (!cands.length && o.at && Number.isFinite(o.at.x) && Number.isFinite(o.at.y)) {
      cands = [{ x: o.at.x + st.cam[0], y: o.at.y + st.cam[1], r: 0, d: 0 }]; // {x,y} = the solver's screen hint at the camera in force
    }
    if (!cands.length) {
      const c = liveRects[0] || cast.get(uid);
      if (!c || c.hidden || c.w <= 0) throw new Divergence(`uid ${uid} has a live hit rect on map ${mp.map}`, `uid${uid}`, [...cast.keys()].map((k) => `uid${k}`).join(','), { model: model && model.error ? model.error : null });
      cands = [{ x: c.x + (c.w >> 1), y: c.y + (c.h >> 1), r: 0, d: 0 }];
    }
    if (staticOccluders.length && cands.length > 1) {
      const clear = cands.filter((c) => !isStaticBlocked(c.x, c.y));
      if (clear.length) cands = clear;
    }
    if (patrollers.length && cands.length > 1) {
      const scored = cands.map((c) => {
        const ps = patrolPointStats(model, patrollers, c.x, c.y);
        return { ...c, patrolBlocked: ps.blocked, patrolRun: ps.minMaxRun, patrolRatio: ps.minClearRatio };
      });
      const unblocked = scored.filter((c) => !c.patrolBlocked);
      cands = (unblocked.length ? unblocked : scored).sort(
        (a, b) => (b.patrolRun - a.patrolRun) || (b.patrolRatio - a.patrolRatio) || (b.r - a.r) || (a.d - b.d),
      );
    }
    const maxX = model && !model.error ? Math.max(0, model.fieldW - DESIGN.w) : 0;
    const maxY = model && !model.error ? Math.max(0, model.fieldH - DESIGN.h) : 0;
    for (let round = 0; round < 4; round += 1) {
      const cam = st.cam;
      const vis = cands.filter((c) => screenOk(c.x - cam[0], c.y - cam[1]));
      if (vis.length) {
        const best = patrollers.length
          ? vis[0]
          : vis.slice().sort((a, b) => (b.r - a.r) || (a.d - b.d))[0];
        return { fx: best.x, fy: best.y, sx: best.x - cam[0], sy: best.y - cam[1], r: best.r, cam: cam.slice(), map: mp.map, band: mp.band };
      }
      const best = cands[0];
      const want = [clamp(best.x - 640, 0, maxX), clamp(best.y - 384, 0, maxY)];
      const delta = [want[0] - cam[0], want[1] - cam[1]];
      if (Math.abs(delta[0]) < 1 && Math.abs(delta[1]) < 1) break;
      await panBy(delta[0], delta[1]);
    }
    throw new Divergence(`uid ${uid} can be panned on screen`, 'on-screen point', `cam ${st.cam.join(',')} cands ${cands.length}`, { map: mp.map });
  }
  /** Drag the field so the camera moves by (dx,dy) design px (play.fieldPan's sign:
   *  the view displacement = the finger vector negated). Needs a quiet frontier. */
  async function panBy(dx, dy) {
    const ds0 = await dsOf();
    const cam0 = camOf(ds0);
    if (cam0) st.cam = cam0;
    const mp0 = mapOf(ds0);
    const model0 = mp0 ? await fieldModel(mp0.map) : null;
    const maxX = model0 && !model0.error ? Math.max(0, model0.fieldW - DESIGN.w) : Infinity;
    const maxY = model0 && !model0.error ? Math.max(0, model0.fieldH - DESIGN.h) : Infinity;
    let remX = dx;
    let remY = dy;
    const doPanDrag = async (dxs, dys) => {
      const mark = await fireSeq();
      await drag(640 + dxs / 2, 384 + dys / 2, 640 - dxs / 2, 384 - dys / 2, 12, { settle: 380 });
      const { fire, ds } = await fireAfter(mark);
      const m = /^pan:(-?\d+),(-?\d+)$/.exec(fire);
      if (!m) throw new Divergence('the drag pans the field', 'pan:x,y', fire || '(no gesture written)', { waits: ds.rop6Waits });
      const before = st.cam.slice();
      st.cam = [+m[1], +m[2]];
      st.stats.pans = (st.stats.pans || 0) + 1;
      remX -= st.cam[0] - before[0];
      remY -= st.cam[1] - before[1];
      return st.cam[0] !== before[0] || st.cam[1] !== before[1];
    };
    // a drag can move the camera by >= 24 px only (slop 20) and lands within ~4 px of the ask (css floor)
    for (let i = 0; i < 6 && (Math.abs(remX) > 12 || Math.abs(remY) > 12); i += 1) {
      const sx = Math.abs(remX) > 12 ? clamp(remX, -900, 900) : 0;
      const sy = Math.abs(remY) > 12 ? clamp(remY, -500, 500) : 0;
      const dxs = Math.abs(sx) >= 24 || sx === 0 ? sx : Math.sign(sx) * 24;
      const dys = Math.abs(sy) >= 24 || sy === 0 ? sy : Math.sign(sy) * 24;
      if (!(await doPanDrag(dxs, dys))) break; // clamped
    }
    // Two-step nudge for 6..23 px residuals (below the 24 px single-drag slop floor,
    // above checkExpect's +-6 px tolerance): drag +-40 px inside field bounds, then back.
    const nudgeAxis = async (axis) => {
      const rem = axis === 0 ? remX : remY;
      const cur = st.cam[axis];
      const max = axis === 0 ? maxX : maxY;
      if (Math.abs(rem) <= 5 || Math.abs(rem) >= 24) return;
      if ((rem > 0 && cur >= max) || (rem < 0 && cur <= 0)) return;
      const aux = (cur + 40 <= max && (cur - 40 < 0 || rem < 0)) ? 40 : (cur - 40 >= 0 ? -40 : 0);
      if (aux === 0) return;
      if (!(await doPanDrag(axis === 0 ? aux : 0, axis === 1 ? aux : 0))) return;
      const r2 = axis === 0 ? remX : remY;
      if (Math.abs(r2) >= 24) await doPanDrag(axis === 0 ? clamp(r2, -900, 900) : 0, axis === 1 ? clamp(r2, -500, 500) : 0);
    };
    await nudgeAxis(0);
    await nudgeAxis(1);
    return st.cam.slice();
  }

  /** Wait until any earlier patrolling sprite has a clear cut runway over `(pt.fx, pt.fy)`. */
  async function waitClearOfPatrol(pt, uid) {
    const ds0 = await dsOf();
    const mp = mapOf(ds0);
    if (!mp) return;
    const model = await fieldModel(mp.map);
    if (!model || model.error) return;
    const live0 = freshLiveUids(ds0, mp.map);
    if (!live0.size) return;
    const { patrollers } = inspectEarlierObjects(model, uid, st.castValid ? castOf(ds0) : new Map(), live0);
    if (!patrollers.length) return;
    const stats = patrolPointStats(model, patrollers, pt.fx, pt.fy);
    if (stats.blocked || !stats.active.length) return;
    const lookahead = Math.min(10, Math.max(4, Math.floor(stats.minMaxRun / 2)));
    const isClearNow = (luMap) => stats.active.every((p) => {
      const lu = luMap.get(p.uid);
      if (!lu) return true;
      for (let k = 0; k <= lookahead; k += 1) {
        if (!p.clearFlags[(lu.cut + k) % p.cuts]) return false;
      }
      return true;
    });
    if (isClearNow(live0)) return;
    const t0 = Date.now();
    while (Date.now() - t0 < 7000 * TK_SLOW) {
      await sleep(30);
      if (isClearNow(freshLiveUids(await dsOf(), mp.map))) return;
    }
  }

  /** Tap one chosen point and classify what fired (uses the page's chased path). */
  async function fieldTapAt(pt, uid) {
    await waitClearOfPatrol(pt, uid);
    const mark = await fireSeq();
    const pre = await dsOf();
    const len0 = crossOf(pre).length;
    await tap(pt.sx, pt.sy, { settle: 180 });
    const fa = await fireAfter(mark);
    let ds = fa.ds;
    const fire = fa.fire;
    const cm = camOf(ds);
    if (cm && /^tap:(field|fire|hud)/.test(fire)) { if (cm[0] !== st.cam[0] || cm[1] !== st.cam[1]) st.notes.push(`cam desync ${st.cam} -> ${cm}`); st.cam = cm; st.castValid = true; }
    // the chase lands on the next frame: give the path one beat to grow
    for (let k = 0; k < 6 && crossOf(ds).length === len0 && /^tap:field:/.test(fire); k += 1) { await sleep(60); ds = await dsOf(); }
    const cross = crossOf(ds);
    const fresh = cross.length >= len0 ? cross.slice(len0) : cross;
    const tapped = fresh.find((e) => e.startsWith('field-tap:'));
    takeCross(ds);
    let kind = 'other';
    if (tapped) {
      const m = /^field-tap:(\d+):(\d+)$/.exec(tapped);
      kind = m && +m[1] === uid ? 'hit' : 'foreign';
      if (kind === 'foreign' && m) {
        const mp = mapOf(ds);
        const model = mp ? await fieldModel(mp.map) : null;
        if (sameScript(model, +m[1], uid)) kind = 'alias'; // the same script fired: uid answered through its twin
      }
    } else if (/^tap:fire:/.test(fire)) kind = 'miss';
    else if (/^tap:field:/.test(fire)) kind = 'hit?'; // fired but the path entry is not visible yet
    return { kind, fire, fresh, ds };
  }

  // ---- inventory ---------------------------------------------------------------------------
  /** Where to strike the ItemBut twin (0,0,166,86; Menu 0,0,119,120 sits under its left part).
   *  x in 120..162 stays clear of MenuBut; among the candidates prefer a point no field object
   *  owns, so a tap that finds the ItemBut HIDDEN (empty hands) is a pure frontier miss. */
  async function hudItemPoint() {
    const ds = await dsOf();
    const hud = parseHits(ds.rop6HudHits);
    const hasHud = hud.some((h) => h.name === '_pnlTMenuBut');
    const ib = hud.find((h) => h.name === '_pnlTItemBut') || null;
    if (hasHud && !ib) return { x: 1197, y: 43, owned: false, hidden: true, hud };
    const box = ib || { x: 1114, y: 0, w: 166, h: 86 };
    const mp = mapOf(ds);
    const model = mp ? await fieldModel(mp.map) : null;
    const cam = st.cam;
    const cands = [
      [box.x + (box.w >> 1), box.y + (box.h >> 1)],
      [box.x + box.w - 23, box.y + 43],
      [box.x + box.w - 16, box.y + 20],
      [box.x + box.w - 16, box.y + 66],
      [box.x + 24, box.y + 43],
      [box.x + (box.w >> 1), box.y + 12],
      [box.x + (box.w >> 1), box.y + box.h - 12],
    ];
    if (ib) return { x: box.x + (box.w >> 1), y: box.y + (box.h >> 1), owned: false, shown: true, hud };
    for (const [px, py] of cands) {
      if (!inRect(px, py, box)) continue;
      const hit = model && !model.error ? modelHit(model, px + cam[0], py + cam[1]) : null;
      if (!hit) return { x: px, y: py, owned: false, hud };
    }
    // every ItemBut point is also a field object's point: the caller must know the ItemBut is SHOWN before striking
    return { x: clamp(box.x + (box.w >> 1), box.x + 4, box.x + box.w - 4), y: box.y + (box.h >> 1), owned: true, hud };
  }
  /** [TXF3] H-SV3-2(f): the inventory an op251 left open (USE or OK type), or null. The page routes
   *  every canvas tap to it while it is up, so callers must reuse it, close it (USE only) or refuse (OK) —
   *  never strike the ItemBut through it. */
  async function reopenedInven() {
    const inv = inventoryOf(await dsOf());
    return inv.shown ? inv : null;
  }
  /** [TXF3] H-SV3-2(f): the prologue of every field/HUD step (tap, pan, menu, disarm is separate): a USE-type
   *  re-open with nothing asserted is closed by the implicit GoGame (the device's only field exit, which drops
   *  the arm; the plan carries no step for that close); an OK-type re-open has no GoGame, so the step is refused
   *  by name (the plan's next step there is always a press inside the inventory). */
  async function closeReopenForFieldStep(kind) {
    const re = await reopenedInven();
    if (!re) return;
    if (!re.go) {
      throw new Divergence(`${kind} with an OK-type inventory open (op251 u16@8 != 0: no GoGame; the press stays inside it)`, 'an inventory step (use/merge)', `open:${re.state},${re.hits.map((h) => h.name).join(',')}`, { gap: 'inven-open-ok-type', invenType: 0 });
    }
    await closeInven();
    note(`implicit GoGame before ${kind}: a USE-type op251 re-open was up (nothing asserted)`);
  }
  async function openInven() {
    // [TXF3] H-SV3-2(f): an op251 re-open is already up: reuse it (a player presses inside it), never strike
    // the ItemBut through it (that tap would route into the open form)
    const re = await reopenedInven();
    if (re) return { ...re, reused: true };
    const q = await awaitQuiet();
    if (!q.quiet) throw new Divergence('the inventory opens at a quiet frontier', 'quiet', { waits: q.waits, popup: popupOf(q.ds) });
    let p = await hudItemPoint();
    if (p.hidden) {
      throw new Divergence('the ItemBut opens the inventory', 'inven shown', 'closed', {
        fire: '(no strike: live rop6HudHits shows HUD without _pnlTItemBut)',
        hud: (p.hud || []).map((h) => h.name),
        hands: 'ItemBut hidden (empty hands)',
      });
    }
    if (p.owned) {
      // Every ItemBut point is also a FIELD object's point (map 6: uid9's trigger spans the top strip). With EMPTY hands the ItemBut is
      // hidden and a strike there is a field tap that fires that object's script (seen: 6090 fired by a hands read). Ask the page first:
      // a poke at a free point publishes the HUD twins as they are now (rop6HudHits, every frontier tap, app.js rop6PpHudTapAt); strike
      // only a SHOWN ItemBut (the HUD answers before the field, app.js frontier branch); a hidden one means empty hands, no strike at all.
      await poke();
      const dr = await drain({ quietMs: 300 });
      if (dr.parked) throw new Divergence('the inventory opens at a quiet frontier', 'quiet', `parked on ${dr.parked}`);
      const hud = parseHits((dr.ds || await dsOf()).rop6HudHits);
      const ib = hud.find((h) => h.name === '_pnlTItemBut');
      if (!ib) throw new Divergence('the ItemBut opens the inventory', 'inven shown', 'closed', { fire: '(no strike: every ItemBut point is field-owned and the fresh HUD shows no ItemBut)', hud: hud.map((h) => h.name), hands: 'ItemBut hidden (empty hands)' });
      p = { x: clamp(ib.x + (ib.w >> 1), ib.x + 4, ib.x + ib.w - 4), y: ib.y + (ib.h >> 1), owned: true };
    }
    const mark = await fireSeq();
    await tap(p.x, p.y, { settle: 320 });
    const fa = await fireAfter(mark);
    let ds = fa.ds;
    const inv = inventoryOf(ds);
    if (!inv.shown) {
      // the tap fell on the field (ItemBut hidden = empty hands) or a wait fed on it
      const fire = fa.fire;
      if (/^tap:(field|fire|hud)/.test(fire)) st.castValid = true;
      takeCross(ds);
      const hud = parseHits(ds.rop6HudHits);
      // the strike point was free by the model: a field OBJECT answering it is an unplanned script, never "empty hands"
      if (/^tap:field:\d+/.test(fire)) throw new Divergence('an ItemBut strike fires no field object', 'hud | miss', fire, { gap: 'read-fired-object', at: [p.x, p.y], hud: hud.map((h) => h.name) });
      const dr = await drain({ quietMs: 300 });
      ds = dr.ds || ds;
      throw new Divergence('the ItemBut opens the inventory', 'inven shown', ds.rop6Inven || 'closed', { fire, hud: hud.map((h) => h.name), hands: hud.some((h) => h.name === '_pnlTItemBut') ? 'ItemBut present' : 'ItemBut hidden (empty hands)' });
    }
    return inv;
  }
  async function closeInven() {
    let ds = await dsOf();
    let inv = inventoryOf(ds);
    if (!inv.shown) return inv;
    // [TXF3] H-SV3-2(f): an OK-type re-open (op251 u16@8 != 0) shows no GoGame (THEATER SetInvenType
    // @0x1a95e6-e8 hides member +0x2a8): closing it is refused by name, never tapped blindly
    if (!inv.go) throw new Divergence('the inventory publishes GoGame', '_sgGoGame', inv.hits.map((h) => h.name).join(','), { gap: 'inven-open-ok-type', invenType: 0 });
    await tap(inv.go.x + (inv.go.w >> 1), inv.go.y + (inv.go.h >> 1), { settle: 330 });
    ds = await dsOf();
    inv = inventoryOf(ds);
    if (ds.rop6Inven !== 'closed') throw new Divergence('GoGame closes the inventory', 'closed', ds.rop6Inven);
    return inv;
  }
  /** The hands, slot order, read through the real inventory (opens + closes it). With empty hands
   *  the ItemBut twin is hidden (device-exact: it shows only when gotCount > 0), the strike is a
   *  clean frontier miss and the answer is []. [TXF3] H-SV3-2(f): a re-opened inventory is read as found
   *  and left open (its press belongs to the plan's next step; an OK type has no GoGame to close with). */
  async function readHands() {
    let inv;
    try { inv = await openInven(); } catch (e) {
      if (e instanceof Divergence && e.extra && e.extra.hands === 'ItemBut hidden (empty hands)') return [];
      throw e;
    }
    const items = inv.slots.map((s) => s.item);
    if (!inv.reused) await closeInven();
    return items;
  }
  async function selectSlot(inv, slot) {
    const s = inv.slots.find((x) => x.slot === slot);
    if (!s) throw new Divergence(`slot ${slot} holds an item`, slot, inv.slots.map((x) => `slot${x.slot}i${x.item}`).join(','));
    await tap(s.rect.x + (s.rect.w >> 1), s.rect.y + (s.rect.h >> 1), { settle: 330 });
    const ds = await dsOf();
    if (ds.rop6InvenTap !== `select:${slot}`) throw new Divergence('the slot tap selects', `select:${slot}`, ds.rop6InvenTap || '');
    return inventoryOf(ds);
  }
  /** Inventory -> select the slot holding `item` (the LAST one, like the reference executor) -> USE:
   *  arms it and closes. With `allowFired` the USE press may fire a script instead (v1.1 `use` without uid).
   *  [TXF3] H-SV3-2(f): inside a re-opened inventory the press is made as found (USE or Ok twin: the device's
   *  press); a re-open is never closed here (an OK type has no GoGame, and a form still shown after a fired
   *  press is the script's own re-open for the next step). Returns `reused` when the inventory was re-opened. */
  async function armItem(item, o = {}) {
    const inv0 = await openInven();
    const held = inv0.slots.filter((s2) => s2.item === item);
    const slot = held.length ? held[held.length - 1] : null;
    if (!slot) {
      if (!inv0.reused) await closeInven();
      throw new Divergence(`item ${item} is held`, item, inv0.slots.map((s2) => s2.item));
    }
    const inv1 = await selectSlot(inv0, slot.slot);
    const use = inv1.use(slot.slot) || inv1.ok(slot.slot) || inv1.anyUse || inv1.anyOk;
    if (!use || use.w <= 0) throw new Divergence('the USE/Ok twin publishes for the selected slot', `_sgUseBut${slot.slot}|_sgOkBut${slot.slot}`, inv1.hits.map((h) => h.name).join(','));
    if (inv0.reused) note(`use ${item}: the press goes inside the re-opened inventory (type ${inv0.type === 0 ? 'OK' : 'USE'})`);
    await tap(use.x + (use.w >> 1), use.y + (use.h >> 1), { settle: 380 });
    const ds = await dsOf();
    const rec = String(ds.rop6InvenTap || '');
    if (rec === `use:${slot.slot}:armed` && ds.rop6Inven === 'closed') return { slot: slot.slot, fired: null, reused: !!inv0.reused };
    const m = new RegExp(`^use:${slot.slot}:(\\d+)$`).exec(rec);
    if (o.allowFired && m) {
      if (!inv0.reused && inventoryOf(ds).shown) await closeInven().catch(() => null);
      return { slot: slot.slot, fired: +m[1], reused: !!inv0.reused };
    }
    throw new Divergence('USE arms the item and closes the inventory', `use:${slot.slot}:armed/closed`, `${rec}/${ds.rop6Inven}`);
  }
  /** [FGR] Inventory -> select the slot holding `item` (the LAST one, like the reference executor) ->
   *  the `_sgPassBut<char>` twin of pass slot `char` (0|1, H-SV3-2(a): ANY shown slot, not only the slot
   *  CheckNShowPassTxt names): arms it and closes (script -1), or fires the item's PASS script. With
   *  `allowFired` the PASS press may fire (v1.1 `pass` without uid). Like armItem, a press inside a
   *  re-opened inventory goes as found and a re-open is never closed here. */
  async function passItem(item, char, o = {}) {
    if (!Number.isInteger(char) || char < 0 || char > 1) throw new Divergence('pass step char', '0|1', char);
    const inv0 = await openInven();
    const held = inv0.slots.filter((s2) => s2.item === item);
    const slot = held.length ? held[held.length - 1] : null;
    if (!slot) {
      if (!inv0.reused) await closeInven();
      throw new Divergence(`item ${item} is held`, item, inv0.slots.map((s2) => s2.item));
    }
    const inv1 = await selectSlot(inv0, slot.slot);
    const but = inv1.pass(char);
    if (!but || but.w <= 0) throw new Divergence(`the Pass twin of slot ${char} is shown`, `_sgPassBut${char}`, inv1.hits.map((h) => h.name).join(','), { gap: 'pass-not-shown', item, char });
    if (inv0.reused) note(`pass ${item}: the press goes inside the re-opened inventory (type ${inv0.type === 0 ? 'OK' : 'USE'})`);
    // [FGR] F-FGR7: the press taps the twin's VISIBLE part (like a player), never a center a
    // sibling covers (only the sibling pass twins occlude: backs/lights render behind the button)
    const sibs = inv1.hits.filter((h) => h.name !== but.name && h.name.indexOf('_sgPassBut') === 0);
    const pt = visibleTapPoint(but, sibs);
    if (!pt) throw new Divergence(`the Pass twin of slot ${char} has a visible part`, 'exclusive tap point', `${but.x},${but.y},${but.w},${but.h} fully covered by ${sibs.map((h) => h.name).join('+')}`, { gap: 'pass-fully-covered', item, char });
    if (pt.x !== but.x + (but.w >> 1) || pt.y !== but.y + (but.h >> 1)) note(`pass ${item}: _sgPassBut${char} center covered, pressing the visible part (${pt.x},${pt.y})`);
    await tap(pt.x, pt.y, { settle: 380 });
    const ds = await dsOf();
    const rec = String(ds.rop6InvenTap || '');
    if (rec === `pass:${slot.slot}:armed` && ds.rop6Inven === 'closed') return { slot: slot.slot, fired: null, reused: !!inv0.reused };
    const m = new RegExp(`^pass:${slot.slot}:(\\d+)$`).exec(rec);
    if (o.allowFired && m) {
      if (!inv0.reused && inventoryOf(ds).shown) await closeInven().catch(() => null);
      return { slot: slot.slot, fired: +m[1], reused: !!inv0.reused };
    }
    throw new Divergence('PASS arms the item and closes the inventory', `pass:${slot.slot}:armed/closed`, `${rec}/${ds.rop6Inven}`);
  }
  /** [TXF3] H-SV3-2(f): like armItem, a merge inside a re-opened inventory presses as found (the Add
   *  art shows in both types) and never closes a re-open (an OK type has no GoGame). A form still shown after
   *  a mergefired press in an OK re-open is left open (the page keeps it: open issue, no plan reaches it). */
  async function mergeItems(x, y) {
    const inv0 = await openInven();
    const sx = inv0.slots.find((s) => s.item === x);
    const sy = inv0.slots.find((s) => s.item === y && (x !== y || s.slot !== (sx ? sx.slot : -1)));
    if (!sx || !sy) {
      if (!inv0.reused) await closeInven();
      throw new Divergence(`items ${x}+${y} are held`, [x, y], inv0.slots.map((s) => s.item));
    }
    const inv1 = await selectSlot(inv0, sx.slot);
    const add = inv1.add(sy.slot);
    if (!add || add.w <= 0) throw new Divergence('the Add twin publishes for the partner slot', `_sgAddBut${sy.slot}`, inv1.hits.map((h) => h.name).join(','));
    if (inv0.reused) note(`merge ${x}+${y}: the press goes inside the re-opened inventory (type ${inv0.type === 0 ? 'OK' : 'USE'})`);
    await tap(add.x + (add.w >> 1), add.y + (add.h >> 1), { settle: 380 });
    let ds = await dsOf();
    const rec = String(ds.rop6InvenTap || '');
    if (!rec.startsWith(`add:${sx.slot}+${sy.slot}:`)) throw new Divergence('the Add tap merges', `add:${sx.slot}+${sy.slot}:*`, rec);
    if (/:fail-popup|:silent/.test(rec)) {
      // the game refuses this pair: leave the UI clean, then report it
      const dr = await drain({ quietMs: 200 });
      if (!inv0.reused) await closeInven().catch(() => null);
      throw new Divergence('the pair merges', 'itempop', rec, { drained: dr.quiet });
    }
    let merged = null;
    if (/:itempop:/.test(rec)) {
      // [p6-FGR] F-FGR11: a scriptless recipe (SET_12 script -1: the result is inserted, no follow-up) shows the
      // popup (rc>0) and its close correctly lands mergepop-empty: invenMergePopClose fires lastMerge.script, which
      // the merge unconditionally mirrored (vm.js:3390), so empty is exclusive to script -1 (lastMerge's only writer;
      // the plan expects no block change). The Add rec carries the script id (app.js:30024).
      const scriptless = /:itempop:-1$/.test(rec);
      // Tap each counted ready result once and let the close marker prove the landing.
      const tapHit = async (hit) => {
        await tap(clamp(hit.x + (hit.w >> 1), 8, 1272), clamp(hit.y + (hit.h >> 1), 8, 760), { settle: 0 });
      };
      const closedPop = await tapCountedMergePop(dsOf, tapHit, poll, 20000);
      ds = closedPop.ds;
      merged = closedPop.merged;
      if (scriptless) {
        if (merged !== 'mergepop-empty') throw new Divergence('closing the scriptless merge popup lands clean', 'mergepop-empty', merged);
        note(`merge ${x}+${y}: scriptless recipe (SET_12 script -1), no fire`);
      } else if (!/^mergefired:/.test(merged)) throw new Divergence('closing the merge popup fires the merge script', 'mergefired:N', merged);
    }
    const left = inventoryOf(ds);
    if (left.shown && left.go) await closeInven();
    return { rec, merged, reused: !!inv0.reused };
  }

  // ---- in-game menu -----------------------------------------------------------------------
  async function menuRow(row) {
    const q = await awaitQuiet();
    if (!q.quiet) throw new Divergence('the menu opens at a quiet frontier', 'quiet', { waits: q.waits });
    await closeReopenForFieldStep('menu'); // [TXF3] H-SV3-2(f): implicit GoGame (USE) or named refusal (OK)
    await poke();
    const d1 = await drain({ quietMs: 300 });
    const hud = parseHits((d1.ds || {}).rop6HudHits);
    const mb = hud.find((h) => h.name === '_pnlTMenuBut');
    if (!mb) throw new Divergence('the MenuBut twin is published', '_pnlTMenuBut', hud.map((h) => h.name));
    const ib = hud.find((h) => h.name === '_pnlTItemBut');
    const y = ib ? (ib.y + ib.h + mb.y + mb.h) >> 1 : mb.y + (mb.h >> 1);
    await tap(mb.x + (mb.w >> 1), y, { settle: 500 });
    let ds = await dsOf();
    if (!String(ds.rop6MenuScreen || '').startsWith('open')) throw new Divergence('the MenuBut opens the in-game menu', 'open:*', ds.rop6MenuScreen || '');
    const rows = parseHits(ds.rop6MenuHits);
    const r = rows.find((c) => c.name === `row${row}`);
    const cancel = rows.find((c) => c.name === 'cancel');
    if (!r || !cancel) throw new Divergence('menu row + cancel published', `row${row}+cancel`, rows.map((c) => c.name));
    await tap(r.x + (r.w >> 1), r.y + (r.h >> 1), { settle: 350 });
    ds = await dsOf();
    for (let rt = 0; rt < 14 && /form-missing/.test(String(ds.rop6MenuRow || '')); rt += 1) {
      await sleep(500);
      await tap(r.x + (r.w >> 1), r.y + (r.h >> 1), { settle: 350 });
      ds = await dsOf();
    }
    const opened = String(ds.rop6MenuRow || '');
    // The opened mode may arm an entry guide that blocks the cancel taps below
    const driver = /:mode:(\w+)$/.exec(opened)?.[1] || '';
    const guideLane = driver === 'MissionMenu' ? 'mission'
      : driver === 'CollectionMenu' ? 'collection' : '';
    if (guideLane) await dismissEntryGuide(page, guideLane, { pointer: mode });
    const cx = cancel.x + (cancel.w >> 1);
    const cy = cancel.y + 2; // row0's touch eats the band centre; only the top strip reaches Cancel
    await tap(cx, cy, { settle: 400 });
    await tap(cx, cy, { settle: 400 });
    ds = await dsOf();
    if (!/:mode:/.test(opened)) throw new Divergence('the menu row opens its mode', 'row:mode:*', opened);
    return { opened, closed: ds.rop6MenuScreen || '' };
  }

  // ---- minigames (MG1's finger paths) ----------------------------------------------------------
  const MG_GAME = { roll: 'rollNumber', keypad: 'keypad', type2: 'keypad', morse: 'keypad', passDecode: 'passDecode', dial: 'dialLock', lockpick: 'lockpick', scratch: 'scratch' };
  const readLive = async () => minigameOf(await dsOf());
  const readMgHits = async () => new Map(parseHits((await dsOf()).rop6MinigameHits).map((h) => [h.name, h]));
  async function waitLive(pred, ms, what) {
    return poll(async () => {
      const ds = await dsOf();
      const lv = minigameOf(ds);
      return lv && pred(lv, String(ds.rop6MinigameHits || '')) ? { ok: true, value: lv } : { ok: false, detail: JSON.stringify(lv).slice(0, 140) };
    }, ms, what, 100);
  }
  const waitTerminal = (ms, what) => waitLive((l) => l.terminal === true, ms, what);
  async function waitMgRelease(ms, what) {
    return poll(async () => {
      const d = await dsOf();
      return waitsOf(d).includes('minigame') ? { ok: false, detail: `waits=${waitsOf(d).join(',')}` } : { ok: true, value: d };
    }, ms, what, 100);
  }
  async function tapMgCell(hits, name) {
    const h = hits.get(name);
    if (!h) throw new Divergence(`minigame hit ${name} published`, name, [...hits.keys()].join(','));
    await tap(h.x + (h.w >> 1), h.y + (h.h >> 1), { settle: 250 });
    const ds = await dsOf();
    return { leg: String(ds.rop6MinigameTap || ''), live: minigameOf(ds) };
  }
  const keyHitName = (ch) => (ch === '*' ? 'KeyStar' : ch === '#' ? 'KeySharp' : `Key${ch}`);
  const passDecodeDigitRecorded = (live, prefix) => {
    if (!live || live.game !== 'passDecode' || live.mode !== 0 || live.count !== prefix.length || !Array.isArray(live.input)) return false;
    const got = live.input.slice(0, prefix.length);
    return got.length === prefix.length && got.every((v, at) => v === prefix[at]);
  };
  async function typePadCode(code, enter = true, opts = {}) {
    const hits = await readMgHits();
    const digits = String(code);
    for (let i = 0; i < digits.length; i += 1) {
      const { leg, live } = await tapMgCell(hits, keyHitName(digits[i]));
      if (leg.indexOf(':key:') < 0) throw new Divergence(`digit ${digits[i]} routes`, ':key:', leg);
      if (opts.passDecode && !passDecodeDigitRecorded(live, digits.slice(0, i + 1))) {
        throw new Divergence(`passDecode digit ${digits[i]} records in mode 0`, digits.slice(0, i + 1), live ? { game: live.game, mode: live.mode, count: live.count, input: live.input } : null);
      }
    }
    if (enter) {
      const { leg } = await tapMgCell(hits, 'KeyEnter');
      if (leg.indexOf(':enter') < 0) throw new Divergence('ENTER routes', ':enter', leg);
    }
  }
  async function rollWheelTo(hits, wi, target) {
    const h = hits.get(`W${wi}`);
    if (!h) throw new Divergence(`strip W${wi} published`, `W${wi}`, [...hits.keys()].join(','));
    const cx = h.x + (h.w >> 1);
    const cy = h.y + (h.h >> 1);
    for (let guard = 0; guard < 8; guard += 1) {
      const lv = await readLive();
      if (lv && lv.terminal) return lv;
      const cur = lv.wheels[wi];
      if (cur === target) return lv;
      const up = (target - cur + 10) % 10;
      const dn = (cur - target + 10) % 10;
      const dirUp = up <= dn;
      const steps = dirUp ? up : dn;
      const span = steps * 31 + 15;
      await drag(cx, dirUp ? cy + span / 2 : cy - span / 2, cx, dirUp ? cy - span / 2 : cy + span / 2, Math.max(6, steps * 2), { settle: 300 });
    }
    throw new Divergence(`wheel ${wi} reaches ${target}`, target, (await readLive()).wheels);
  }
  async function dialArcExit(cx, cy, radius, fromDeg, toDeg, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i += 1) {
      const a = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
      pts.push([cx + radius * Math.cos(a), cy - radius * Math.sin(a)]);
    }
    const aEnd = (toDeg * Math.PI) / 180;
    pts.push([cx + 200 * Math.cos(aEnd), cy - 200 * Math.sin(aEnd)]);
    await dragPath(pts, { settle: 300 });
    return String((await dsOf()).rop6MinigameTap || '');
  }
  async function dialWheelTo(cx, cy, wi, target) {
    const R = 130;
    for (let guard = 0; guard < 10; guard += 1) {
      const live = await readLive();
      if (live.terminal) return live;
      if (live.wheelIdx !== wi) throw new Divergence(`still dialling wheel ${wi}`, wi, live.wheelIdx);
      if (live.r5 === target) {
        await tap(cx + R, cy, { settle: 350 });
        const tp = String((await dsOf()).rop6MinigameTap || '');
        if (tp.indexOf('dialLock:commit') < 0) throw new Divergence(`wheel ${wi} commits`, 'dialLock:commit', tp);
        return readLive();
      }
      const err = (target - live.r5 + 50) % 50;
      const deg = Math.max(Math.min(err * 7.2, 60) - 1.5, 10);
      const leg = await dialArcExit(cx, cy, R, 90, 90 - deg, 10);
      if (leg.indexOf('move-outside-ring') < 0) throw new Divergence('stage arc unarms without commit', 'move-outside-ring', leg);
    }
    throw new Divergence(`wheel ${wi} reaches r5 ${target}`, target, (await readLive()).r5);
  }
  const xov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
  const yov = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;
  async function pickStep(dx, live) {
    const l = live || await readLive();
    const fb = l.pickFat;
    const px = Math.min(1260, Math.max(20, Math.floor(fb.x + fb.w / 2)));
    const py = Math.min(738, Math.max(20, Math.floor(fb.y + fb.h / 2)));
    await dragPath([[px, py], [px + dx, py + 10]], { settle: 120 });
  }
  const pickTip = (live) => live.pickThin.x + live.pickThin.w;
  async function waitWinWindow() {
    return poll(async () => {
      const l = await readLive();
      if (l.terminal) return { ok: true, value: l };
      const pin = l.pins[l.idx];
      if (!pin) return { ok: true, value: l };
      return pin.rec7 === 0 && pin.cut >= 9 && pin.cut <= 20 ? { ok: true, value: l } : { ok: false, detail: `idx=${l.idx} rec7=${pin.rec7} cut=${pin.cut}` };
    }, 60000, 'lockpick armed mid-sweep window', 40);
  }
  async function drivePickWin() {
    for (let guard = 0; guard < 400; guard += 1) {
      const live = await readLive();
      if (live.terminal) return live;
      if (live.mode !== 0) { await sleep(100); continue; }
      const tip = pickTip(live);
      if (live.idx >= live.count) {
        if (xov(live.pickThin, live.endZone) && yov(live.pickThin, live.endZone)) { await sleep(100); continue; }
        await pickStep(16, live);
        continue;
      }
      const edge = live.pins[live.idx].box.x;
      if (tip > edge) { await sleep(100); continue; }
      if (tip > edge - 14) {
        const fresh = await waitWinWindow();
        if (fresh.terminal) return fresh;
        await pickStep(12, fresh);
      } else {
        await pickStep(Math.max(10, Math.min(32, Math.floor(edge - 14 - tip))), live);
      }
    }
    throw new Divergence('lockpick win driver finishes', 'terminal', 'gesture budget exhausted');
  }
  async function waitKillWindow() {
    const t0 = Date.now();
    for (;;) {
      const l = await readLive();
      if (l.terminal) return l;
      const pin = l.pins[l.idx];
      if (!pin) return l;
      if (l.mode === 0 && pin.rec7 === 0 && pin.cut <= 1) return l;
      if (Date.now() - t0 > 60000) throw new Divergence('lockpick kill window', 'cut<=1', `idx=${l.idx} rec7=${pin.rec7} cut=${pin.cut}`);
    }
  }
  async function drivePickDeath() {
    for (let guard = 0; guard < 400; guard += 1) {
      const live = await readLive();
      if (live.terminal) return 'dead';
      if (live.mode !== 0) { await sleep(100); continue; }
      if (live.idx >= live.count) return 'passed';
      const tip = pickTip(live);
      const edge = live.pins[live.idx].box.x;
      if (tip > edge) { await sleep(100); continue; }
      if (tip > edge - 14) {
        const fresh = await waitKillWindow();
        if (fresh.terminal) return 'dead';
        if (fresh.idx >= fresh.count) return 'passed';
        await pickStep(12, fresh);
      } else {
        await pickStep(Math.max(10, Math.min(32, Math.floor(edge - 14 - tip))), live);
      }
    }
    throw new Divergence('lockpick death driver finishes', 'terminal', 'gesture budget exhausted');
  }
  /** Play the parked minigame with the finger; returns { game, verdictScp }. */
  async function playMinigame(kind, input) {
    const game = MG_GAME[kind];
    if (!game) throw new Divergence('minigame kind', Object.keys(MG_GAME), kind);
    const inp = input && typeof input === 'object' && !Array.isArray(input) ? input : { value: input };
    // A passDecode cancel rides the standalone CancelBtn while its keys stay hidden outside mode 0.
    const passDecodeCancel = inp.cancel === true && game === 'passDecode';
    const live0 = await waitLive(passDecodeCancel ? minigameParked(game, undefined, { cancelOnly: true }) : minigameParked(game), 20000, `minigame ${game} parked`);
    let hits = await readMgHits();
    if (inp.cancel === true) {
      await tapMgCell(hits, 'CancelBtn');
    } else if (kind === 'roll') {
      const v = inp.digits ?? inp.value ?? inp.key;
      const digits = Array.isArray(v) ? v.map(Number) : String(v).padStart(4, '0').split('').map(Number);
      for (let i = 0; i < digits.length; i += 1) await rollWheelTo(hits, i, digits[i]);
    } else if (kind === 'keypad' || kind === 'type2' || kind === 'morse') {
      await typePadCode(String(inp.code ?? inp.value ?? inp.key), inp.enter !== false);
    } else if (kind === 'passDecode') {
      const tries = Array.isArray(inp.value) ? inp.value : Array.isArray(inp.codes) ? inp.codes : [inp.code ?? inp.value ?? inp.key];
      await waitLive(minigameParked('passDecode', (l) => l.mode === 0), 20000, 'passDecode intro runs to mode 0');
      for (let t = 0; t < tries.length; t += 1) {
        await typePadCode(String(tries[t]), true, { passDecode: true });
        if (t < tries.length - 1) await waitLive((l, rawHits) => l.terminal || (l.game === 'passDecode' && l.mode === 0 && l.tries >= t + 1 && minigameTargetsReady('passDecode', rawHits)), 15000, `passDecode tries climb to ${t + 1}`);
      }
    } else if (kind === 'dial') {
      const v = inp.wheels ?? inp.value ?? inp.key;
      const wheels = Array.isArray(v) ? v.map(Number) : [];
      if (!wheels.length) throw new Divergence('dial input', 'array of wheel targets', v);
      await waitLive(minigameParked('dialLock', (l) => l.mode === 0), 20000, 'dial intro runs to mode 0');
      const dc = /(?:^|;)C:(-?\d+),(-?\d+),(\d+),(\d+)/.exec(String((await dsOf()).rop6MinigameHits || ''));
      if (!dc) throw new Divergence('dial centre published', 'C:cx,cy', (await dsOf()).rop6MinigameHits || '');
      for (let wi = 0; wi < wheels.length; wi += 1) await dialWheelTo(+dc[1], +dc[2], wi, wheels[wi]);
    } else if (kind === 'lockpick') {
      await waitLive(minigameParked('lockpick', (l) => l.mode === 0), 20000, 'lockpick intro runs to mode 0');
      if (inp.mode === 'die' || inp.mode === 'lose') {
        const r = await drivePickDeath();
        if (r !== 'dead') throw new Divergence('the armed-pin touch dies', 'dead', r);
      } else await drivePickWin();
    } else if (kind === 'scratch') {
      hits = await readMgHits();
      const area = hits.get('area');
      if (!area) throw new Divergence('scratch area published', 'area', [...hits.keys()].join(','));
      for (let stroke = 0; stroke < 60; stroke += 1) {
        const lv = await readLive();
        if (lv && lv.terminal) break;
        const y = area.y + 8 + ((stroke * 15) % Math.max(1, area.h - 16));
        const ltr = stroke % 2 === 0;
        const pts = [];
        for (let k = 0; k <= 12; k += 1) {
          const f = ltr ? k / 12 : 1 - k / 12;
          pts.push([area.x + 8 + (area.w - 16) * f, y]);
        }
        await dragPath(pts, { settle: 200 });
      }
    }
    const term = await waitTerminal(25000, `minigame ${game} terminal`);
    await waitMgRelease(20000, `minigame ${game} releases the park`);
    return { game: term.game || live0.game, verdictScp: term.verdictScp };
  }

  // ---- DSL steps ----------------------------------------------------------------------------------
  const asSet = (csv) => String(csv).split(',').map((s2) => s2.trim()).filter(Boolean).sort().join(',');
  const camPair = (c) => (Array.isArray(c) ? c : c && Number.isFinite(c.x) && Number.isFinite(c.y) ? [c.x, c.y] : null);

  /** Wait until the game reaches a PLAYER wait (text/choice/popup/qte/minigame) or a quiet frontier,
   *  passing through host-driven motion parks WITHOUT a tap (the solver pump: `{end:'wait'|'quiet'|'verdict'}`). */
  async function settlePlayerWait(o = {}) {
    // An ending can chain 35 timed narration windows (112150). Let each
    // fresh window renew the idle budget without tapping through any of them.
    // A frozen window, a stuck popup and the total run still have bounds.
    const budget = o.budgetMs ?? 180000;
    const hardLimit = o.budgetMs ?? 900000;
    const quietMs = (o.quietMs ?? 420) * TK_SLOW; // [TXF] guest frames at 30 fps
    const t0 = Date.now();
    let progress = t0;
    let previousMono = false;
    let lastKey = null;
    let since = 0;
    for (;;) {
      const ds = await dsOf();
      const w = waitsOf(ds);
      const mono = w.includes('mono');
      const now = Date.now();
      if (now - progress > budget || now - t0 > hardLimit) return { state: 'stuck', ds, waits: w };
      if (mono && !previousMono) progress = now;
      previousMono = mono;
      if (o.notices !== false && ds.rop6Tutorial && w.includes('network') && await dismissTutorialIfShown(ds)) {
        lastKey = null;
        continue;
      }
      if (popupOf(ds) && !w.includes('printpopup') && !w.includes('itempop') && o.notices !== false) {
        // a HOST notice (the op224 hint / goal OnlyText): a modal the VM never waits on, so it is not on the
        // plan's timeline (the solver's facade has no such thing): dismiss it on its OK twin
        await strikePopup(ds);
        lastKey = null;
        continue;
      }
      if (await dismissIngameGuide(ds) > 0) {
        lastKey = null;
        continue;
      }
      // Only a mounted Talent form can require input during 'talk'. An
      // ordinary scripted talk (e.g. 68451 after tutorial 23) runs on time.
      // The timed ItemPop reports a player wait only in hold before a queued close.
      // Intro and closing frames keep polling under the budgets above.
      const readyItemPop = w.includes('itempop') && itemPopReady(ds);
      const playerWait = w.some((x) => PLAYER_WAITS.includes(x) && (x !== 'itempop' || readyItemPop));
      if (popupOf(ds) || playerWait || (w.includes('talk') && talentOf(ds))) {
        return { state: 'wait', ds, waits: w };
      }
      if (w.length === 0 && !fieldTransitionPending(ds)) {
        const key = stateKey(ds);
        const now = Date.now();
        if (key !== lastKey) { lastKey = key; since = now; } else if (now - since >= (statusOf(ds) === 'done' ? quietMs * 0.6 : quietMs * 1.6)) return { state: 'quiet', ds, waits: w };
      } else lastKey = null; // a motion park resolves by itself
      await sleep(60);
    }
  }

  /** Compare the oracle with a step's `expect`; returns the list of mismatches. Read right after the step: `block`,
   *  `map`, `waits`, `cam`, `verdict`, and `fired` (an ordered subsequence of the step's OWN fires when `scope.pathFrom` is
   *  given, as run() does: the page's chased path appended since the previous step ended; a bare call searches the last 16
   *  entries). `item` is DEFERRED: the hands are readable only at a quiet frontier (inventory by touch), so a claimed
   *  CHANGE is verified at the next quiet point (verifyPendingItem); a claim that a DIFFERENT claim replaces before any
   *  quiet frontier is reported in res.unverified, never dropped. A claim that REPEATS the previous one is not re-read
   *  mid-plan; [TXF] the LAST declared claim (a change or a repeat) is read again at the plan end when a step declared it
   *  after its last read (verifyLastClaim). */
  async function checkExpect(expect, out, stepIndex, scope = {}) {
    if (!expect || typeof expect !== 'object') return [];
    const bad = [];
    const ds = await dsOf();
    if (expect.block !== undefined && Number(ds.rop6Block) !== Number(expect.block)) bad.push({ key: 'block', expected: expect.block, got: ds.rop6Block });
    if (expect.map !== undefined) {
      const m = mapOf(ds);
      if (!m || m.map !== Number(expect.map)) bad.push({ key: 'map', expected: expect.map, got: m ? m.map : null });
    }
    if (expect.waits !== undefined && asSet(waitsOf(ds).join(',')) !== asSet(expect.waits)) bad.push({ key: 'waits', expected: expect.waits, got: waitsOf(ds).join(',') });
    if (expect.fired !== undefined) {
      const want = Array.isArray(expect.fired) ? expect.fired : [expect.fired];
      const path3 = crossOf(ds);
      // [TXF] V-TX mustFix 4: scoped to the step's OWN fires (a session reset restarts the path: then all of it)
      const own = Number.isInteger(scope.pathFrom) ? (path3.length >= scope.pathFrom ? path3.slice(scope.pathFrom) : path3) : path3.slice(-Math.max(want.length + 12, 16));
      let at = -1;
      for (const w of want) { at = own.indexOf(w, at + 1); if (at < 0) break; }
      if (at < 0) bad.push({ key: 'fired', expected: want, got: own.slice(-12) });
    }
    if (expect.verdict !== undefined) {
      // the verdict scp this step's own minigame finished with (the sticky terminal can be
      // replaced by a later park in the drained chain), else the live sticky terminal
      const mg = minigameOf(ds);
      const got = out && out.verdictScp !== undefined ? out.verdictScp : mg ? mg.verdictScp : null;
      if (got !== expect.verdict) bad.push({ key: 'verdict', expected: expect.verdict, got });
    }
    if (expect.cam !== undefined) {
      const want = camPair(expect.cam);
      const c = st.cam;
      if (!want || Math.abs(c[0] - want[0]) > 6 || Math.abs(c[1] - want[1]) > 6) bad.push({ key: 'cam', expected: expect.cam, got: { x: c[0], y: c[1] } });
    }
    if (expect.item !== undefined && Array.isArray(expect.item)) {
      const list = expect.item.map(Number);
      const j = JSON.stringify(list);
      // a read costs inventory taps (and, with empty hands or a field-owned ItemBut, a poke that re-fires the map's first band):
      // mid-plan only a CLAIMED change is read; the last declared claim is read once more at the plan end (verifyLastClaim)
      if (j !== st.itemPrev) {
        // [TXF] V-TX mustFix 4: a claim still pending here was never readable (no quiet frontier since it was made) and a
        // DIFFERENT claim now replaces it: REPORT it (res.unverified), never drop it silently
        if (st.pendingItem) {
          st.unverified.push({
            step: st.pendingItem.step, last: st.pendingItem.last, key: 'item', expected: st.pendingItem.expected, supersededBy: stepIndex ?? -1,
            why: 'superseded before a quiet frontier: the hands are read through the inventory, which opens only at a quiet frontier',
          });
        }
        st.pendingItem = { expected: list, step: stepIndex ?? -1, last: stepIndex ?? -1 };
      } else if (st.pendingItem) st.pendingItem.last = stepIndex ?? st.pendingItem.last;
      // [TXF] V-TXF mustFix 1: the LAST declared claim, a change OR a repeat (a repeat of a fresh row's empty start included)
      if (j !== st.itemPrev || !st.lastClaim) st.lastClaim = { expected: list, json: j, from: stepIndex ?? -1, last: stepIndex ?? -1, readAt: null };
      else st.lastClaim.last = stepIndex ?? st.lastClaim.last;
      st.itemPrev = j;
    }
    return bad;
  }
  /** Verify the pending hands expectation when the frontier is quiet (else it stays pending). A match is logged in
   *  st.verified (res.verified): which claim (first + last step that made it) was read at which step. */
  async function verifyPendingItem(force = false) {
    const p = st.pendingItem;
    if (!p) return null;
    const q = await awaitQuiet({ budgetMs: (force ? 8000 : 500) * TK_SLOW, quietMs: 250 }); // [TXF] the quiet window doubles at 30 fps: so does its budget
    if (!q.quiet || (q.ds && q.ds.rop6State && q.ds.rop6State !== 'play')) return null;
    st.pendingItem = null;
    const hands = await readHands();
    if (JSON.stringify(hands) !== JSON.stringify(p.expected)) return { key: 'item', expected: p.expected, got: hands, from: p.step, last: p.last };
    st.verified.push({ step: p.step, last: p.last, readAt: st.curStep, hands });
    if (st.lastClaim && st.lastClaim.json === JSON.stringify(p.expected)) st.lastClaim.readAt = st.curStep; // [TXF] the last claim, read here
    return null;
  }
  /** [TXF] V-TXF mustFix 1: the plan-end read of the LAST declared item claim. Mid-plan only a claimed CHANGE is read, so a
   *  wrong claim that merely REPEATS the previous one was never read (V-TXF's injection B: `[]` at the solver plan's steps
   *  13-14 while the itempop gave item 1 -> ok:true). At the plan end the last declared claim, a change or a repeat (a fresh
   *  row's empty start included), is read once more unless a read at or after its LAST declaration already matched it.
   *  Returns null (matched, or nothing to read), a mismatch {key:'item', expected, got, from, last}, or {unread: claim} when
   *  the frontier does not go quiet. Still not read: a wrong repeat mid-plan that a DIFFERENT claim replaces (TX1 s.3). */
  async function verifyLastClaim() {
    const c = st.lastClaim;
    if (!c || (c.readAt !== null && c.readAt >= c.last)) return null;
    const q = await awaitQuiet({ budgetMs: 8000 * TK_SLOW, quietMs: 250 });
    if (!q.quiet || (q.ds && q.ds.rop6State && q.ds.rop6State !== 'play')) return { unread: c };
    const hands = await readHands();
    if (JSON.stringify(hands) !== c.json) return { key: 'item', expected: c.expected, got: hands, from: c.from, last: c.last };
    st.verified.push({ step: c.from, last: c.last, readAt: 'end', hands });
    st.lastClaim = null;
    return null;
  }

  async function needFrontier(what, o = {}) {
    if (st.strict) {
      const s2 = await settlePlayerWait();
      if (s2.state !== 'quiet') throw new Divergence(`${what} at a quiet frontier (DSL v1.1: only an explicit advance answers text)`, 'quiet', { state: s2.state, waits: s2.waits.join(','), popup: popupOf(s2.ds), block: s2.ds.rop6Block }, { strict: true });
      return s2.ds;
    }
    let q = await awaitQuiet();
    if (!q.quiet) {
      const dr = await drain({ stopAt: o.stopAt });
      if (dr.parked) throw new Divergence(`${what} needs the frontier`, 'quiet', `parked on ${dr.parked}`, { block: (dr.ds || {}).rop6Block });
      q = await awaitQuiet();
    }
    if (q.quiet && await dismissIngameGuide(q.ds) > 0) {
      q = await awaitQuiet();
      if (!q.quiet) {
        const dr = await drain({ stopAt: o.stopAt });
        if (dr.parked) throw new Divergence(`${what} needs the frontier`, 'quiet', `parked on ${dr.parked}`, { block: (dr.ds || {}).rop6Block });
        q = await awaitQuiet();
      }
    }
    if (!q.quiet) throw new Divergence(`${what} needs the frontier`, 'quiet', { waits: q.waits, popup: popupOf(q.ds) });
    return q.ds;
  }

  async function stepTap(step) {
    const uid = step.uid;
    if (!Number.isInteger(uid)) throw new Divergence('tap step uid', 'integer', uid);
    await needFrontier('tap uid');
    await closeReopenForFieldStep('tap'); // [TXF3] H-SV3-2(f): implicit GoGame (USE) or named refusal (OK)
    const notes = [];
    let last = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let pt = await choosePoint(uid, { at: attempt === 0 ? step.at : undefined });
      if (!screenOk(pt.sx, pt.sy)) throw new Divergence('tap point is on screen', 'on-screen', `${pt.sx},${pt.sy}`, { uid });
      if (attempt === 0 && await residencyRisk(pt, uid)) {
        // a foreign script lies over the point and uid's sprite set may not be resident: a first tap there would fire
        // the WRONG script for good. One safe frontier poke publishes the cast and lets the page load the sets.
        await ensureCast([uid]).catch((e) => { st.notes.push(`ensureCast: ${e.message}`); });
        await needFrontier('tap uid (after cast refresh)');
        pt = await choosePoint(uid, { at: step.at });
      }
      const res = await fieldTapAt(pt, uid);
      last = res;
      note(`tap uid${uid} @${pt.sx | 0},${pt.sy | 0} cam ${pt.cam} -> ${res.kind} ${res.fire} ${res.fresh.join('>')}`);
      if (res.kind === 'hit' || res.kind === 'hit?' || res.kind === 'alias') {
        if (res.kind === 'alias') notes.push(`aliased:${res.fresh.join('>')}`);
        return { uid, at: [pt.fx, pt.fy], fired: res.fresh, attempts: attempt + 1, notes };
      }
      notes.push(`${res.kind}:${res.fire}:${res.fresh.join('>')}`);
      // a FOREIGN script has fired (the wrong object answered; real state moved on): stop here in BOTH dialects instead of tapping
      // past it. Only a clean miss (no object fired: a re-show or nothing) is retried, after the drain settles it.
      if (res.kind === 'foreign') throw new Divergence(`uid ${uid} fires its band (a foreign script answered)`, `field-tap:${uid}:*`, `${res.kind} ${res.fire} ${res.fresh.join('>')}`, { notes, foreign: res.fresh });
      const dr = await drain({ quietMs: 300 });
      if (dr.parked) break;
      await sleep(attempt === 0 ? 550 : 350); // sprite residency / async continuation
      await needFrontier('tap uid retry');
    }
    const dsEnd = await dsOf();
    const mpEnd = mapOf(dsEnd);
    const modelEnd = mpEnd ? await fieldModel(mpEnd.map) : null;
    const nRects = modelEnd && !modelEnd.error ? modelRects(modelEnd, uid).length : null;
    throw new Divergence(`uid ${uid} fires its band`, `field-tap:${uid}:*`, last ? `${last.kind} ${last.fire} ${last.fresh.join('>')}` : 'no attempt', { notes, modelHitRects: nRects, untappable: nRects === 0 ? 'device-untappable: the sprite has no cut-0 hit area' : undefined });
  }
  /** A first tap at pt.fx,fy would meet a foreign script while the target's sprite has no live rect yet. */
  async function residencyRisk(pt, uid) {
    const ds = await dsOf();
    const mp = mapOf(ds);
    const model = mp ? await fieldModel(mp.map) : null;
    if (!model || model.error) return false;
    const me = model.uidObj.get(uid);
    if (!me || me.kind !== 'sprite') return false; // a trigger rect has no sprite set to wait for
    const cast = castOf(ds);
    if (st.castValid && cast.has(uid) && !cast.get(uid).pending) return false; // published live
    const h = unloadedHit(model, pt.fx, pt.fy);
    return !!h && h.fires && h.uid !== uid && !sameScript(model, h.uid, uid);
  }
  async function stepUse(step) {
    const { item, uid } = step;
    if (!Number.isInteger(item)) throw new Divergence('use step item', 'integer', item);
    if (uid === undefined || uid === null) {
      // v1.1 `use` without a uid: arm only; the USE press itself may fire a script
      await needFrontier('use');
      const armed = await armItem(item, { allowFired: true });
      return { item, slot: armed.slot, fired: armed.fired, ...(armed.reused ? { reused: true } : {}) };
    }
    if (!Number.isInteger(uid)) throw new Divergence('use step uid', 'integer', uid);
    await needFrontier('use');
    // [TXF3] H-SV3-2(f): inside a re-opened inventory the press goes FIRST (it leaves the form with a fresh
    // arm, like a player; a poke or pan now would route into the open form). The press must arm and close
    // (script -1): a fired USE script plus an armed tap is the solver's split shape (use, advances, tap),
    // refused here by name, like the reference executor's use-tap:<uid>:inven-reopened.
    let armed = null;
    if (await reopenedInven()) {
      try {
        armed = await armItem(item);
      } catch (e) {
        if (e instanceof Divergence && e.what === 'USE arms the item and closes the inventory') {
          throw new Divergence(`armed item ${item} taps uid ${uid} but its USE press inside the re-open fired a script (split it: use, advances, tap)`, 'use:armed/closed', e.got, { gap: 'inven-reopened', item, uid });
        }
        throw e;
      }
      await needFrontier('use (after the re-open press)');
    }
    await ensureCast([uid]).catch((e) => { st.notes.push(`ensureCast: ${e.message}`); });
    await needFrontier('use (after cast refresh)');
    // choose the point BEFORE arming (a foreign band while armed is the op211 denial)
    const pt = await choosePoint(uid, { at: step.at });
    if (!armed) armed = await armItem(item);
    const pt2 = { ...pt, cam: st.cam.slice(), sx: pt.fx - st.cam[0], sy: pt.fy - st.cam[1] };
    if (!screenOk(pt2.sx, pt2.sy)) throw new Divergence('armed tap point is on screen', 'on-screen', `${pt2.sx},${pt2.sy}`, { uid });
    const res = await fieldTapAt(pt2, uid); // no retry: a foreign band while armed is the denial wedge
    note(`use ${item} @uid${uid} ${pt2.sx | 0},${pt2.sy | 0} -> ${res.kind} ${res.fire} ${res.fresh.join('>')}`);
    if (res.kind !== 'hit' && res.kind !== 'hit?' && res.kind !== 'alias') throw new Divergence(`armed item ${item} fires uid ${uid}`, `field-tap:${uid}:*`, `${res.kind} ${res.fire} ${res.fresh.join('>')}`, { slot: armed.slot });
    return { item, uid, slot: armed.slot, at: [pt.fx, pt.fy], fired: res.fresh, ...(armed.reused ? { reused: true } : {}) };
  }
  /** [FGR] v1.1 `pass`: H-SV3-2(a-b): the PASS press (select item -> `_sgPassBut<char>`); with `uid`
   *  the pass-armed tap of the same step (no PASS script fired: nothing to settle in between). Mirrors stepUse. */
  async function stepPass(step) {
    const { item, char, uid } = step;
    if (!Number.isInteger(item)) throw new Divergence('pass step item', 'integer', item);
    if (uid === undefined || uid === null) {
      // v1.1 `pass` without a uid: the PASS press itself may fire the item's PASS script
      await needFrontier('pass');
      const armed = await passItem(item, char, { allowFired: true });
      return { item, char, slot: armed.slot, fired: armed.fired, ...(armed.reused ? { reused: true } : {}) };
    }
    if (!Number.isInteger(uid)) throw new Divergence('pass step uid', 'integer', uid);
    await needFrontier('pass');
    // like stepUse: inside a re-opened inventory the press goes FIRST; a fired PASS script plus an armed tap
    // is the split shape (pass, advances, tap), refused here by name, like the reference pass-tap:*:inven-reopened
    let armed = null;
    if (await reopenedInven()) {
      try {
        armed = await passItem(item, char);
      } catch (e) {
        if (e instanceof Divergence && e.what === 'PASS arms the item and closes the inventory') {
          throw new Divergence(`armed item ${item} taps uid ${uid} but its PASS press inside the re-open fired a script (split it: pass, advances, tap)`, 'pass:armed/closed', e.got, { gap: 'inven-reopened', item, char, uid });
        }
        throw e;
      }
      await needFrontier('pass (after the re-open press)');
    }
    await ensureCast([uid]).catch((e) => { st.notes.push(`ensureCast: ${e.message}`); });
    await needFrontier('pass (after cast refresh)');
    // choose the point BEFORE arming (a foreign band while armed is the op211 denial)
    const pt = await choosePoint(uid, { at: step.at });
    if (!armed) armed = await passItem(item, char);
    const pt2 = { ...pt, cam: st.cam.slice(), sx: pt.fx - st.cam[0], sy: pt.fy - st.cam[1] };
    if (!screenOk(pt2.sx, pt2.sy)) throw new Divergence('armed tap point is on screen', 'on-screen', `${pt2.sx},${pt2.sy}`, { uid });
    const res = await fieldTapAt(pt2, uid); // no retry: a foreign band while armed is the denial wedge
    note(`pass ${item} char${char} @uid${uid} ${pt2.sx | 0},${pt2.sy | 0} -> ${res.kind} ${res.fire} ${res.fresh.join('>')}`);
    if (res.kind !== 'hit' && res.kind !== 'hit?' && res.kind !== 'alias') throw new Divergence(`armed item ${item} fires uid ${uid}`, `field-tap:${uid}:*`, `${res.kind} ${res.fire} ${res.fresh.join('>')}`, { slot: armed.slot });
    return { item, char, uid, slot: armed.slot, at: [pt.fx, pt.fy], fired: res.fresh, ...(armed.reused ? { reused: true } : {}) };
  }
  async function stepMerge(step) {
    const { x, y } = step;
    if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Divergence('merge step x+y', 'integers', [x, y]);
    await needFrontier('merge');
    const r = await mergeItems(x, y);
    note(`merge ${x}+${y} -> ${r.rec} ${r.merged || ''}`);
    return { x, y, ...r };
  }
  /** v1.1 `disarm`: drop the use-cursor (inventory close = GoGame, the leg-0 disarm @0x1aa268-72).
   *  [TXF3] H-SV3-2(f): a re-opened inventory is reused (USE: GoGame closes it); an OK type refuses by name. */
  async function stepDisarm() {
    await needFrontier('disarm');
    try {
      await openInven();
      await closeInven();
      return { disarmed: true };
    } catch (e) {
      if (e instanceof Divergence && e.extra && e.extra.hands === 'ItemBut hidden (empty hands)') return { disarmed: false, note: 'empty hands: nothing can be armed' };
      throw e;
    }
  }
  /** PG6-31 Form-36 tutorial overlay pauses Talent clocks until dismissed by tap: whenever the page
   *  publishes a tutorial (`rop6Tutorial`, e.g. `talent:15` over the state-6 talk), wait for its ready
   *  phase then tap the design centre through the real gesture path (touch or mouse, by mode) and wait
   *  until it clears. Every Talent poll below calls it first, so a tutorial pause never stalls a
   *  select-open / fire / settle wait. Returns true when it dismissed. */
  async function dismissTutorialIfShown(ds) {
    return dismissReadyTutorial(ds, dsOf, () => tap(640, 384, { settle: 50 }), poll);
  }
  /** [FGR] v1.1 `talent` (TL production form 23): TRUE(0)/LIE(1) = one real tap on the live pair's
   *  panel (`rop6TalentHits` TRUE/LIE cells; the page routes the release to play.talentPress and publishes
   *  `rop6TalentTap=true|lie:pressed`); answer 2 = the countdown X leg (no press: the question resolves itself).
   *  The press fires on a LATER tick while `talk` persists, so the step polls for its OWN fire (a new
   *  `verdict:talent:*` entry, or the block moving) before the step's `expect` is checked. */
  async function stepTalent(step) {
    const answer = step.answer;
    if (answer === 2) return talentCountdown(step.expect);
    if (answer !== 0 && answer !== 1) throw new Divergence('talent step answer', '0|1|2', answer);
    const ds0 = await dsOf();
    const len0 = crossOf(ds0).length;
    const block0 = String(ds0.rop6Block);
    // the press is accepted only while the timer panel shows (select phase open; talent-ui.js press).
    // [FGR] F-FGR4: the budget is generous ON PURPOSE — the inter-question talk chains are hundreds of
    // guest ticks of device-true voice the finger must wait out (no skip exists: _pnlTText swallows), e.g.
    // ~700 ticks (~23 s at full rate) between the map-8 belt's Q2 and Q3; a loaded box ticks slower. The
    // poll resolves the moment the select opens, so a big budget costs nothing when the device is fast.
    const live = await poll(async () => {
      let d = await dsOf();
      if (await dismissTutorialIfShown(d)) d = await dsOf();
      const t = talentOf(d);
      const cells = t ? t.hits : [];
      const open = t && t.sel && t.sel.ph === 'open' && cells.some((h) => h.name === 'TRUE') && cells.some((h) => h.name === 'LIE');
      const tk = t && t.talk ? ` ${t.talk.ph || ''}:${t.talk.shown ?? ''}/${t.talk.len ?? ''}` : '';
      return open ? { ok: true, value: t } : { ok: false, detail: `waits=${d.rop6Waits} block=${d.rop6Block} sel=${t && t.sel ? t.sel.ph : '-'}${tk} hits=${d.rop6TalentHits || ''}` };
    }, 240000, 'talent select opens');
    const want = answer === 0 ? 'TRUE' : 'LIE';
    const cell = live.hits.find((h) => h.name === want);
    await tap(cell.x + (cell.w >> 1), cell.y + (cell.h >> 1), { settle: 300 });
    const rec = String((await dsOf()).rop6TalentTap || '');
    const leg = answer === 0 ? 'true' : 'lie';
    if (rec !== `${leg}:pressed`) throw new Divergence('the talent press lands on its panel', `${leg}:pressed`, rec, { answer });
    const fresh = await poll(async () => {
      let d = await dsOf();
      if (await dismissTutorialIfShown(d)) d = await dsOf();
      const p = crossOf(d);
      const f = p.length > len0 ? p.slice(len0) : [];
      const fired = f.some((e) => e.startsWith('verdict:talent:')) || String(d.rop6Block) !== block0;
      return fired ? { ok: true, value: f } : { ok: false, detail: `block=${d.rop6Block} waits=${d.rop6Waits} fresh=${f.join('>')}` };
    }, 20000, 'talent press fires its leg');
    await settleTalentToExpect(step.expect);
    return { answer, tap: rec, fired: fresh };
  }
  /** [FGR] F-FGR5: after a talent fire, the leg script still runs its talk chain (hundreds of guest ticks)
   *  before the planned waits arrive — the block moves at the FIRE, not at the settle. So the step waits for
   *  the planned waits themselves (stable across 3 samples) instead of letting the step check race the chain. */
  async function settleTalentToExpect(expect) {
    const want = expect && typeof expect.waits === 'string' ? expect.waits : null;
    if (want === null) return;
    let stable = 0;
    await poll(async () => {
      let d = await dsOf();
      if (await dismissTutorialIfShown(d)) d = await dsOf();
      const w = asSet(waitsOf(d).join(','));
      const q = asSet(want);
      const match = w === q && (w !== '' || !popupOf(d));
      stable = match ? stable + 1 : 0;
      return stable >= 3 ? { ok: true, value: w } : { ok: false, detail: `waits=${w || '(quiet)'} want=${q || '(quiet)'}` };
    }, 240000, 'talent leg settles to the planned waits');
  }
  /** [FGR] v1.1 `talent` answer 2: the countdown X leg — no finger. The question must resolve itself
   *  (the fire is the cross `verdict:talent:*`, like the reference executor's 2000-tick wait). */
  async function talentCountdown(expect) {
    const len0 = crossOf(await dsOf()).length;
    const fresh = await poll(async () => {
      let d = await dsOf();
      if (await dismissTutorialIfShown(d)) d = await dsOf();
      const p = crossOf(d);
      const f = p.length > len0 ? p.slice(len0) : [];
      return f.length ? { ok: true, value: f } : { ok: false, detail: `waits=${d.rop6Waits} block=${d.rop6Block}` };
    }, 120000, 'talent countdown resolves');
    const tail = fresh[fresh.length - 1];
    if (!tail.startsWith('verdict:talent:')) throw new Divergence('the countdown resolves the question', 'verdict:talent:*', tail);
    await settleTalentToExpect(expect);
    return { answer: 2, fire: tail };
  }
  /** [FGR] v1.1 `talent-swipe`: the op147 talk-stop — one real drag of (dx,dy) from the form centre. The
   *  device acts when the finger leaves its press point by MORE than 99 px on either axis while the window
   *  is armed (the page acts on the move; the release-time check is the fallback); under 99 px is refused
   *  by name before any gesture, like the reference executor. */
  async function stepTalentSwipe(step) {
    const dx = Number(step.dx) || 0;
    const dy = Number(step.dy) || 0;
    if (!(Math.abs(dx) > 99 || Math.abs(dy) > 99)) throw new Divergence('talent-swipe clears 99 px on an axis', '>99px', `${dx},${dy}`, { gap: 'talent-swipe-under-99px' });
    const len0 = crossOf(await dsOf()).length;
    const block0 = String((await dsOf()).rop6Block);
    await poll(async () => {
      let d = await dsOf();
      if (await dismissTutorialIfShown(d)) d = await dsOf();
      const t = talentOf(d);
      const stop = t && t.talk ? t.talk.stop : null;
      return stop === 'armed' ? { ok: true, value: d } : { ok: false, detail: `waits=${d.rop6Waits} block=${d.rop6Block} stop=${stop}` };
    }, 240000, 'talk-stop window arms'); // [FGR] F-FGR4: stop windows ride the same long talk chains; resolves on arm
    const x0 = 640 - Math.round(dx / 2);
    const y0 = 384 - Math.round(dy / 2);
    await drag(x0, y0, x0 + dx, y0 + dy, 8, { settle: 300 });
    const rec = String((await dsOf()).rop6TalentTap || '');
    if (rec !== 'swipe:stopped') throw new Divergence('the swipe stops the talk', 'swipe:stopped', rec, { dx, dy });
    const fresh = await poll(async () => {
      let d = await dsOf();
      if (await dismissTutorialIfShown(d)) d = await dsOf();
      const p = crossOf(d);
      const f = p.length > len0 ? p.slice(len0) : [];
      const fired = f.some((e) => e.startsWith('verdict:talent:')) || String(d.rop6Block) !== block0;
      return fired ? { ok: true, value: f } : { ok: false, detail: `block=${d.rop6Block} waits=${d.rop6Waits} fresh=${f.join('>')}` };
    }, 20000, 'talk-stop fires');
    await settleTalentToExpect(step.expect);
    return { dx, dy, tap: rec, fired: fresh };
  }
  /** [FGR] v1.1 `talent-skip`: the stop window must pass unswiped — NO gesture at all (the STOP act never
   *  runs). Polls until the window closes; an act meanwhile is a divergence (someone swiped). */
  async function stepTalentSkip(step) {
    await poll(async () => {
      let d = await dsOf();
      if (await dismissTutorialIfShown(d)) d = await dsOf();
      const t = talentOf(d);
      const stop = t && t.talk ? t.talk.stop : null;
      if (stop === 'act') throw new Divergence('the stop window passes unswiped', 'no STOP act', 'act');
      return !t || !t.talk || stop === null || stop === 'closed' ? { ok: true, value: d } : { ok: false, detail: `stop=${stop} waits=${d.rop6Waits} block=${d.rop6Block}` };
    }, 300000, 'talk-stop window passes unswiped'); // [FGR] F-FGR4: resolves the moment the window closes
    await settleTalentToExpect(step.expect);
    return { skipped: true };
  }
  // One DSL advance consumes one print wait. A physical tap may only
  // finish typing or turn a page. The live result also distinguishes two
  // consecutive prints with exactly the same text, block and wait kind.
  async function advanceOnePrint(initial) {
    let current = initial;
    let taps = 0;
    // The 15s budget starts at the first dispatch so a slow coordinate
    // lookup before any tap is not charged. Later taps never reset it.
    let start = null;
    while (waitsOf(current).includes('text') && !popupOf(current)) {
      const previous = current.rop6TextTap;
      await tap(640, 384, {
        settle: 80,
        onDispatch: () => { start ??= Date.now(); },
      });
      taps += 1;
      const sent = Date.now();
      current = await dsOf();
      while (current.rop6TextTap === previous && Date.now() - sent < 2000) {
        await sleep(34);
        current = await dsOf();
      }
      const result = current.rop6TextTap;
      if (result !== previous && result?.endsWith(':advance')) {
        // The pointer release can precede the guest frame publishing the
        // next VM wait. Never act on the prior print again in that frame.
        if (current.rop6Tick && waitsOf(current).includes('text') && current.rop6Text === initial.rop6Text) {
          const tick = current.rop6Tick.split('/')[0];
          await poll(async () => {
            const d = await dsOf();
            return d.rop6Tick?.split('/')[0] !== tick ? { ok: true, value: d } : { ok: false, detail: tick };
          }, 3000, 'a guest tick published the next wait after the dialogue release', 30);
        }
        return taps;
      }
      if (result === previous || !result?.endsWith(':reveal') || Date.now() - start > 15000) break;
    }
    throw new Divergence('dialogue release acknowledged', 'advance', current.rop6TextTap ?? 'none',
      { block: current.rop6Block, taps, waits: current.rop6Waits });
  }

  /**
   * Validate a settled frame for one strict advance tap.
   * A visible popup uses its own dismiss path and stays valid here.
   * Without a popup a valid tap wait must be present.
   * A named itempop target must be in the ready hold state.
   * @param {{state: string, ds: object}} settled settled player wait frame
   * @param {string} [wantWait] named wait from the plan step when present
   * @returns {void}
   */
  function validateStrictAdvance(settled, wantWait) {
    const ds = settled.ds;
    const waits = waitsOf(ds);
    const pop = popupOf(ds);
    const tapWait = waits.some((x) => TAP_WAITS.includes(x) && x !== 'choice'
      && (x !== 'itempop' || itemPopReady(ds)));
    if (settled.state !== 'wait' || (!pop && !tapWait)) {
      throw new Divergence('advance finds a tap wait', wantWait || 'text|itempop|printpopup',
        settled.state === 'quiet' ? 'quiet (nothing to advance)' : `waits=${waits.join(',')}`,
        { block: ds.rop6Block, strict: true });
    }
    if (wantWait && !waits.includes(wantWait) && !(wantWait === 'printpopup' && pop)) {
      throw new Divergence('advance finds the named wait', wantWait, `waits=${waits.join(',')}`,
        { block: ds.rop6Block, strict: true });
    }
    if (!pop && wantWait === 'itempop' && !itemPopReady(ds)) {
      throw new Divergence('advance finds a ready itempop', 'ready itempop',
        `itempop=${ds.rop6ItemPop || '-'} waits=${waits.join(',')}`,
        { block: ds.rop6Block, strict: true });
    }
  }

  async function stepAdvance(step) {
    const n = Number.isInteger(step.n) ? step.n : 1;
    let taps = 0;
    if (st.strict) {
      // the solver's semantics: an advance answers ONE tap wait (text / itempop / printpopup); none pending = the plan is wrong
      for (let i = 0; i < n; i += 1) {
        let settled = await settlePlayerWait();
        validateStrictAdvance(settled, step.wait);
        let currentDs = settled.ds;
        // [FGR] F-FGR6: the named wait can hold BENEATH a modal overlay (a hint over an itempop): the modal eats
        // every tap first, so clear modals (bounded) before striking the wait — like a player.
        if (popupOf(currentDs) && step.wait && step.wait !== 'printpopup'
          && waitsOf(currentDs).includes(step.wait)) {
          for (let m = 0; m < 3; m += 1) {
            await strikePopup(await dsOf());
            currentDs = await dsOf();
            if (!popupOf(currentDs)) break;
          }
          // A cleared modal can expose a transitional or vanished underlying wait.
          if (!popupOf(currentDs)) {
            settled = await settlePlayerWait();
            validateStrictAdvance(settled, step.wait);
            currentDs = settled.ds;
          }
        }
        if (!popupOf(currentDs) && waitsOf(currentDs).includes('text')) {
          taps += await advanceOnePrint(currentDs);
        } else {
          if (popupOf(currentDs)) await strikePopup(currentDs); else await tap(640, 384, { settle: 150 });
          taps += 1;
        }
      }
      await settleAdvanceToExpect(step.expect);
      return { taps };
    }
    for (let i = 0; i < n; i += 1) {
      let ds = await dsOf();
      let waits = waitsOf(ds);
      // Settle first for a transitional itempop or a host driven motion park.
      // [p6-INT6] a motion park can outlast the wait step poll cadence so it settles here without a tap.
      // Reuse the settled snapshot so the readiness check and the waits stay paired.
      const needsSettle = (waits.includes('itempop') && !itemPopReady(ds))
        || (waits.length > 0 && !popupOf(ds)
          && !waits.some((x) => PLAYER_WAITS.includes(x) && (x !== 'itempop' || itemPopReady(ds))));
      if (needsSettle) {
        const settled = await settlePlayerWait();
        ds = settled.ds;
        waits = settled.waits;
      }
      const pop = popupOf(ds);
      if (pop) { await strikePopup(ds); taps += 1; continue; }
      if (waits.includes('text') || waits.includes('printpopup')
        || (waits.includes('itempop') && itemPopReady(ds))) { await tap(640, 384, { settle: 150 }); taps += 1; continue; }
      if (waits.length === 0) { if (i === 0) return { noop: true, taps: 0 }; break; }
      throw new Divergence('advance finds a text wait', 'text', waits.join(','), { block: ds.rop6Block });
    }
    return { taps };
  }
  /** [FGR] F-FGR8: after an advance tap the chain may run timed motion (talk) plus a map jump
   *  before the planned post-state parks (S12 step 476: text -> talk seconds -> 26006@8 text) — the
   *  step check must not race it. So the step settles to the PLANNED post-state (the declared
   *  block/map/waits keys, stable x2), bounded, with no extra dialogue taps (talk resolves by time; a second
   *  tap would eat the next line). On expiry it returns and the step check throws precisely. */
  async function settleAdvanceToExpect(expect) {
    if (!expect || typeof expect !== 'object') return;
    const wantBlock = expect.block !== undefined ? String(expect.block) : null;
    const wantMap = expect.map !== undefined ? Number(expect.map) : null;
    const wantWaits = typeof expect.waits === 'string' ? asSet(expect.waits) : null;
    if (wantBlock === null && wantMap === null && wantWaits === null) return;
    let stable = 0;
    const t0 = Date.now();
    for (;;) {
      const d = await dsOf();
      const w = asSet(waitsOf(d).join(','));
      const m = mapOf(d);
      // Form 36 blocks the clock. Dismiss just that overlay, then wait for
      // the same declared post-state through any subsequent timed talk.
      if (d.rop6Tutorial && w === 'network' && await dismissTutorialIfShown(d)) {
        stable = 0;
        continue;
      }
      const completedNotice = !w && statusOf(d) === 'done' && popupOf(d).startsWith('only:');
      const match = (wantBlock === null || String(d.rop6Block) === wantBlock)
        && (wantMap === null || (m && m.map === wantMap))
        && (wantWaits === null || w === wantWaits)
        && (w !== '' || !popupOf(d) || completedNotice);
      stable = match ? stable + 1 : 0;
      if (stable >= 2) return;
      if (Date.now() - t0 > 180000) {
        note(`advance settle expired at block ${d.rop6Block} map ${m ? m.map : '?'} waits ${w || '(quiet)'}`);
        return;
      }
      await sleep(150);
    }
  }
  /** The wait a consumer step (choice / qte / minigame) needs. Lenient: advance text/popups until it
   *  appears (a different consumer wait is a divergence). Strict (v1.1): it must be the wait the
   *  previous step left. */
  // Long conversations can require a reveal and an advance for each line.
  async function awaitConsumerWait(kind, timeoutMs = 120000) {
    if (st.strict) {
      const s2 = await settlePlayerWait();
      if (s2.waits.includes(kind)) return s2.ds;
      throw new Divergence(`a ${kind} wait`, kind, s2.state === 'quiet' ? 'quiet (no wait)' : `waits=${s2.waits.join(',')}${popupOf(s2.ds) ? ' +popup' : ''}`, { block: s2.ds.rop6Block, strict: true });
    }
    const t0 = Date.now();
    for (;;) {
      const ds = await dsOf();
      const w = waitsOf(ds);
      if (w.includes(kind)) return ds;
      const other = ['choice', 'qte', 'minigame', 'talent'].find((k) => k !== kind && w.includes(k));
      if (other) throw new Divergence(`a ${kind} wait`, kind, `parked on ${other}`, { block: ds.rop6Block, waits: ds.rop6Waits });
      if (Date.now() - t0 > timeoutMs) throw new Divergence(`a ${kind} wait appears`, kind, `waits=${ds.rop6Waits || ''} block=${ds.rop6Block}`, { text: ds.rop6Text });
      const dr = await drain({ stopAt: { choice: true, qte: true }, quietMs: 250, maxSteps: 60 });
      if (dr.parked && dr.parked !== kind) {
        const d2 = await dsOf();
        throw new Divergence(`a ${kind} wait`, kind, `parked on ${dr.parked}`, { block: d2.rop6Block });
      }
      if (dr.parked === kind) return dr.ds;
      await sleep(150);
    }
  }
  async function stepChoice(step) {
    const row = step.row;
    if (!Number.isInteger(row)) throw new Divergence('choice step row', 'integer', row);
    await awaitConsumerWait('choice');
    const ds = await poll(async () => {
      const d = await dsOf();
      return waitsOf(d).includes('choice') && parseHits(d.rop6ChoiceHits).length >= 2 ? { ok: true, value: d } : { ok: false, detail: `waits=${d.rop6Waits} hits=${d.rop6ChoiceHits || ''}` };
    }, 6000, 'choice rows published');
    const rows = parseHits(ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
    const pick = rows.find((r) => r.name === `row${row}`);
    if (!pick) throw new Divergence(`choice row ${row} published`, `row${row}`, rows.map((r) => r.name));
    let ch = '';
    for (let t = 0; t < 3 && !/:confirm$/.test(ch); t += 1) {
      await tap(clamp(pick.x + (pick.w >> 1), 8, 1272), pick.y + (pick.h >> 1), { settle: 420 });
      ch = String((await dsOf()).rop6Choice || '');
      if (!ch.startsWith(`${row}:hit`)) throw new Divergence('the row release lands on that row', `${row}:hit:*`, ch);
    }
    if (!/:confirm$/.test(ch)) throw new Divergence('the release on the highlighted row confirms (ChangeAnsMot T @0x1b57b0)', `${row}:hit:*:confirm`, ch);
    await poll(async () => {
      const d = await dsOf();
      // A confirmed answer can immediately open the next question (e.g.
      // 223023 -> 223200). Require the engine's answer edge into that block
      // so a highlighted row or an unconsumed tap cannot count as a close.
      const nextChoice = d.rop6Block !== ds.rop6Block
        && crossOf(d).at(-1) === `select-answer:${d.rop6Block}`
        && d.rop6Cross !== ds.rop6Cross;
      return waitsOf(d).includes('choice') && !nextChoice
        ? { ok: false, detail: `block=${d.rop6Block} waits=${d.rop6Waits} sel=${d.rop6ChoiceSel || ''}` }
        : { ok: true, value: d };
    }, 4000, 'the select closes at the TalkBack motion-2 end');
    return { row, choice: ch };
  }
  async function stepQte(step, openingFrame = null) {
    const initial = openingFrame || (await dsOf());
    const len0 = crossOf(initial).length;
    const winning = step.outcome !== 'lose';
    let observed = null;
    try {
      observed = !st.strict && winning && readyQteGesture(initial) ? initial : await awaitConsumerWait('qte');
    } catch (e) {
      // a release QTE filled by a stale held point (F6) can be over before the step looks at it: the page
      // chased its verdict band meanwhile
      const ds = await dsOf();
      const fresh = crossOf(ds).slice(len0).filter((x) => /^verdict:qte:/.test(x));
      if (e instanceof Divergence && fresh.length) {
        st.notes.push(`qte ${step.kind} won itself before the step (${fresh.join('>')}): stale held point (F6)`);
        // [TXF] marked: no executor finger touched this QTE (a port artefact, never counted as a gesture win)
        const f6 = { prefill: null, finger: false, selfWon: true, block: ds.rop6Block };
        st.f6Log.push({ step: st.curStep, kind: step.kind, ...f6, fires: fresh });
        return { kind: step.kind, outcome: 'self-won', selfWon: fresh, f6 };
      }
      throw e;
    }
    const so = {};
    const readyFrame = winning && observed && readyQteGesture(observed) ? observed : null;
    const r = await winQte({ kind: step.kind, lose: step.outcome === 'lose', staleOut: so }, readyFrame);
    // win vs lose is not published for most kinds (the verdict fires its band the tick it resolves): the plan asserts the
    // verdict band with expect.block / expect.fired. [TXF] The timing kind carries the page's own judged down (rop6TqPress).
    return {
      kind: step.kind, outcome: step.outcome || 'win', seen: r.seen,
      ...(so.stale ? { staleHold: so.stale } : {}),
      ...(r.f6 ? { f6: r.f6 } : {}),
      ...(r.timing ? { timing: timingSummary(r.timing) } : {}),
    };
  }
  /** [TXF] The compact form of a timing tap for the step log: where the finger went down and what the page judged. */
  function timingSummary(t) {
    const p = t.press || {};
    return { want: t.want, entries: t.entries, twoTick: t.twoTick, inw: p.inw, verdict: p.verdict, scp: p.scp, tick: p.tick, pos: p.pos, afterTicks: t.afterTicks, ...(t.verdictFire ? { verdictFire: t.verdictFire, verdictTick: t.verdictTick } : {}), moment: String(t.moment || '').split(':art:')[0] };
  }
  async function stepMinigame(step) {
    await awaitConsumerWait('minigame');
    const r = await playMinigame(step.kind, step.outcome === 'cancel' ? { cancel: true } : step.input);
    return { kind: step.kind, outcome: step.outcome || 'win', ...r };
  }
  async function stepPan(step) {
    await needFrontier('pan');
    await closeReopenForFieldStep('pan'); // [TXF3] H-SV3-2(f): implicit GoGame (USE) or named refusal (OK)
    const cam = await panBy(Number(step.dx) || 0, Number(step.dy) || 0);
    return { cam };
  }
  async function stepWait(step) {
    const until = String(step.until || '');
    const conds = until.split('&').map((c) => c.trim()).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i).trim(), c.slice(i + 1).trim()]; });
    if (!conds.length) throw new Divergence('wait step until', 'waits=|block=|map=', until);
    const ms = Number.isInteger(step.ms) ? step.ms : 15000;
    const check = (ds) => conds.every(([k, v]) => {
      if (k === 'waits') return asSet(waitsOf(ds).join(',')) === asSet(v);
      if (k === 'block') return Number(ds.rop6Block) === Number(v);
      if (k === 'map') { const m = mapOf(ds); return !!m && m.map === Number(v); }
      return false;
    });
    const ds = await poll(async () => { const d = await dsOf(); return check(d) ? { ok: true, value: d } : { ok: false, detail: `block=${d.rop6Block} waits=${d.rop6Waits} swap=${d.rop6Swap}` }; }, ms, `wait ${until}`, 100);
    return { until, block: ds.rop6Block };
  }
  /** v1.1 `menu {mode}`: strike the HUD twin of that close-mot (0 item, 1 back, 2 talk); the page opens and
   *  closes the mot and publishes `mot<N>:state<S>[:fired<B>]` (the op196 script-armed close). */
  const HUD_MOT = { 0: '_pnlTItemBut', 1: '_pnlTBackBut', 2: '_pnlTTalk' };
  async function hudMot(mode) {
    const name = HUD_MOT[mode];
    if (!name) throw new Divergence('menu mode is a HUD close-mot', Object.keys(HUD_MOT), mode, { gap: 'menu-mode' });
    await needFrontier('menu mode');
    await closeReopenForFieldStep('menu'); // [TXF3] H-SV3-2(f): implicit GoGame (USE) or named refusal (OK)
    await poke();
    const dr = await drain({ quietMs: 300 });
    const hud = parseHits((dr.ds || {}).rop6HudHits);
    const tw = hud.find((h) => h.name === name);
    if (!tw) throw new Divergence(`HUD twin ${name} (mot ${mode}) is shown`, name, hud.map((h) => h.name));
    await tap(tw.x + (tw.w >> 1), tw.y + (tw.h >> 1), { settle: 500 });
    const after = await dsOf();
    const rec = String(after.rop6HudTap || '');
    if (!rec.startsWith(`mot${mode}:`)) throw new Divergence('the HUD twin opens its close-mot', `mot${mode}:*`, rec);
    const m = /:fired(\d+)/.exec(rec);
    return { mode, hudTap: rec, fired: m ? +m[1] : null };
  }
  async function stepMenu(step) {
    if (step.mode !== undefined) return hudMot(step.mode);
    const ds = await dsOf();
    if (ds.rop6State === 'mainmenu') { await hubToEpisode(); await startMissionRow(step.row); return { via: 'hub->episode->row' }; }
    if (ds.rop6State === 'episode') { await startMissionRow(step.row); return { via: 'episode->row' }; }
    if (st.strict) throw new Divergence('a mission-row menu tap from play has a production route', 'the episode list', 'none: in-game mission mode is display + scroll only (LX1-4000-wall s.5)', { gap: 'menu-row-from-play', row: step.row });
    await needFrontier('menu');
    const r = await menuRow(step.row);
    return { via: 'in-game menu', ...r };
  }

  /** Execute one DSL step. Lenient (default): the eager drain after a frontier step is skipped when the next
   *  step consumes the wait itself. Strict (plan.dsl / {strict:true}, the solver's v1.1): NO drain, the step
   *  ends by settling to the next player wait or a quiet frontier, exactly the solver's pump. */
  async function execStep(step, next, openingFrame = null) {
    const strict = st.strict;
    const eager = !strict && step.drain !== false && !(next && ['advance', 'choice', 'qte', 'minigame', 'wait'].includes(next.a));
    const stopAt = { choice: !!(next && next.a === 'choice'), qte: !!(next && next.a === 'qte') };
    let out;
    switch (step.a) {
      case 'tap': out = await stepTap(step); break;
      case 'pan': out = await stepPan(step); break;
      case 'use': out = await stepUse(step); break;
      case 'merge': out = await stepMerge(step); break;
      case 'advance': out = await stepAdvance(step); break;
      case 'choice': out = await stepChoice(step); break;
      case 'minigame': out = await stepMinigame(step); break;
      case 'qte': out = await stepQte(step, openingFrame); break;
      case 'wait': out = await stepWait(step); break;
      case 'menu': out = await stepMenu(step); break;
      case 'disarm': out = await stepDisarm(step); break;
      case 'talent': out = await stepTalent(step); break;
      case 'pass': out = await stepPass(step); break; // [FGR]
      case 'talent-swipe': out = await stepTalentSwipe(step); break; // [FGR]
      case 'talent-skip': out = await stepTalentSkip(step); break; // [FGR]
      default: throw new Divergence('step kind', ['tap', 'pan', 'use', 'pass', 'merge', 'advance', 'choice', 'minigame', 'qte', 'wait', 'menu', 'disarm', 'talent', 'talent-swipe', 'talent-skip'], step.a);
    }
    // [FGR] `pass` drains like `use` in the lenient dialect; the talent kinds never drain (the next step answers the form)
    const frontierStep = ['tap', 'use', 'pass', 'merge', 'minigame', 'qte', 'choice', 'menu'].includes(step.a);
    if (strict) {
      if (step.a !== 'wait') {
        const s2 = await settlePlayerWait();
        if (s2.state === 'stuck') throw new Divergence('post-step wait settles', 'quiet or input', s2.ds.rop6Waits || s2.ds.rop6Popup, { block: s2.ds.rop6Block });
        out.settled = s2.state;
      }
    } else if (eager && frontierStep && step.a !== 'menu') {
      const dr = await drain({ choiceRow: Number.isInteger(step.choiceRow) ? step.choiceRow : 0, stopAt });
      out.drain = { quiet: dr.quiet, parked: dr.parked, taps: dr.taps, qte: dr.qte, answers: dr.answers, ...(dr.f6.length ? { f6: dr.f6 } : {}) };
    } else if (step.a === 'advance' || step.a === 'pan') {
      await sleep(120);
    }
    return out;
  }

  /** Play a plan ({start?, steps, end?, dsl?} or a bare steps array). Stops at the first divergence. `o.strict`
   *  (default: `plan.dsl` present) selects the solver's no-auto-advance semantics. After every step the oracle is
   *  compared with what the step's `expect` can be checked against at that moment (block/map/waits/cam/verdict/fired
   *  at once; `item` deferred). `item` is read through the inventory, which opens only at a quiet frontier: a claimed
   *  CHANGE at the next quiet frontier; a claim that only REPEATS the previous one is not re-read mid-plan; [TXF] the
   *  LAST declared claim (a change or a repeat) is read once more at the plan end, after the `end` check, unless a read
   *  at or after its last declaration already matched it (verifyLastClaim). `res.unverified` lists every claim that
   *  could not be read by touch (a change replaced by a different claim before any quiet frontier, or a claim still
   *  unread at the plan end); `res.verified` the claims read and matched (`readAt` = the step, or 'end'). [TXF]
   *  FAIL-CLOSED by default: an unreadable claim is a divergence at the step that replaced it (or at the plan end). So
   *  `ok:true` means every claimed CHANGE and the last declared claim were read and matched; it does NOT cover a wrong
   *  repeat mid-plan that a different claim later replaces (TX1 s.3; V-TXF's injection B, `[]` at the solver plan's
   *  steps 13-14 vs the real hands [1], was ok:true before the plan-end read and now fails at the end, pinned by the
   *  diverge case). `o.unverified: 'report'` lets a caller that names its unreadable claims (the solver plan's step 214)
   *  run on and assert `res.unverified` itself. */
  async function run(plan, o = {}) {
    const t0 = Date.now();
    const failUnread = o.unverified !== 'report'; // [TXF]
    const steps = Array.isArray(plan) ? plan : plan && plan.steps;
    if (!Array.isArray(steps)) return { ok: false, step: -1, expected: 'plan.steps array', got: typeof steps, oracle: null, steps: [] };
    // res.path = the page's OWN chased fire path (rop6Cross) appended while the plan ran, split per step
    // (steps[i].path) next to the oracle after the step (steps[i].after): the log a reader compares with the plan
    const res = { ok: true, steps: [], path: [], startAt: null, ms: 0, taps: 0 };
    const stats0 = { ...st.stats };
    st.pathLen = null; // the rop6Cross length the next step's fires are counted from (null until the start leg is done)
    st.strict = o.strict !== undefined ? !!o.strict : (!Array.isArray(plan) && plan.dsl !== undefined);
    st.curStep = -1; // the start leg's gestures are tagged -1 (never the previous run's last step)
    st.f6Log = [];
    st.pendingItem = null;
    st.lastClaim = null; // [TXF] V-TXF mustFix 1
    st.unverified = [];
    st.verified = [];
    st.itemPrev = !Array.isArray(plan) && plan.start && Number.isInteger(plan.start.episodeRow) && o.boot !== false ? '[]' : null; // a fresh mission-row store holds nothing (not a read: a repeated [] is read at the plan end if it is the last claim)
    let openingFrame = null;
    try {
      const bootedDs = !Array.isArray(plan) && plan.start && o.boot !== false ? await bootFromStart(plan.start) : null;
      const onlyStep = steps.length === 1 ? steps[0] : null;
      // Reuse the checked boot frame only for a staged single winning QTE
      if (!st.strict && bootedDs && Number.isInteger(plan.start.block) && !Number.isInteger(plan.start.episodeRow)
        && !plan.start.checkpoint && plan.start.save === undefined && onlyStep && onlyStep.a === 'qte'
        && /^(tab|tabrush|release)$/i.test(String(onlyStep.kind || '')) && onlyStep.drain === false && onlyStep.outcome !== 'lose') openingFrame = bootedDs;
      takeCross(openingFrame || (await dsOf()));
      if (st.strict) await settlePlayerWait(); // the start chain runs to its first player wait (the solver pumps before step 0)
      const d0 = openingFrame || (await dsOf());
      st.pathLen = crossOf(d0).length;
      res.startAt = { block: d0.rop6Block ?? null, map: mapOf(d0) ? mapOf(d0).map : null, waits: d0.rop6Waits || '' };
    } catch (e) {
      return fail(res, -1, 'start', e, t0);
    }
    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      const ts = Date.now();
      st.curStep = i;
      try {
        const out = await execStep(step, steps[i + 1], i === 0 ? openingFrame : null);
        const u0 = st.unverified.length;
        const bad = await checkExpect(step.expect, out, i, { pathFrom: st.pathLen });
        if (bad.length) throw new Divergence('expect', Object.fromEntries(bad.map((b) => [b.key, b.expected])), Object.fromEntries(bad.map((b) => [b.key, b.got])), { keys: bad.map((b) => b.key) });
        if (failUnread && st.unverified.length > u0) {
          const u = st.unverified[st.unverified.length - 1];
          throw new Divergence('expect.item is read before a different claim replaces it', { item: u.expected, step: u.step }, `unreadable: replaced at step ${u.supersededBy} before any quiet frontier`, { keys: ['item'], unverified: u });
        }
        const late = await verifyPendingItem();
        if (late) throw new Divergence('expect', { item: late.expected }, { item: late.got }, { keys: ['item'], deferredFrom: late.from, last: late.last });
        const dsA = await dsOf();
        const pth = crossOf(dsA);
        const stepPath = pth.length >= st.pathLen ? pth.slice(st.pathLen) : pth.slice(); // a session reset restarts the path
        st.pathLen = pth.length;
        res.path.push(...stepPath);
        res.steps.push({ i, a: step.a, ms: Date.now() - ts, ...out, after: { block: dsA.rop6Block ?? null, map: mapOf(dsA) ? mapOf(dsA).map : null, waits: dsA.rop6Waits || '' }, path: stepPath });
        if (typeof o.onStep === 'function') o.onStep(i, step, out);
      } catch (e) {
        return fail(res, i, step.a, e, t0, step);
      }
    }
    try {
      const late = await verifyPendingItem(true);
      if (late) throw new Divergence('expect', { item: late.expected }, { item: late.got }, { keys: ['item'], deferredFrom: late.from, last: late.last });
      if (st.pendingItem && failUnread) throw new Divergence('expect.item is read before the plan ends', { item: st.pendingItem.expected, step: st.pendingItem.step }, 'unreadable: the plan ends off a quiet frontier', { keys: ['item'] });
    } catch (e) {
      return fail(res, steps.length, 'end', e, t0);
    }
    if (st.pendingItem) {
      st.unverified.push({ step: st.pendingItem.step, last: st.pendingItem.last, key: 'item', expected: st.pendingItem.expected, why: 'the plan ends off a quiet frontier: the hands cannot be read by touch' });
      st.lastClaim = null; // [TXF] the same claim (a pending change is the last claim): reported once, not read again below
    }
    if (!Array.isArray(plan) && plan.end) {
      const ds = await dsOf();
      const bad = [];
      if (plan.end.map !== undefined) { const m = mapOf(ds); if (!m || m.map !== Number(plan.end.map)) bad.push(['map', plan.end.map, m ? m.map : null]); }
      if (plan.end.block !== undefined && Number(ds.rop6Block) !== Number(plan.end.block)) bad.push(['block', plan.end.block, ds.rop6Block]);
      if (bad.length) return fail(res, steps.length, 'end', new Divergence('plan end', Object.fromEntries(bad.map((b) => [b[0], b[1]])), Object.fromEntries(bad.map((b) => [b[0], b[2]]))), t0);
    }
    // [TXF] V-TXF mustFix 1: the plan-end read of the LAST declared claim, a change or a repeat. After the `end` check, because a
    // read can poke the field and re-fire the map's first band (rop6Block moves; TX1 G10).
    try {
      const lc = await verifyLastClaim();
      if (lc && lc.unread) {
        const c = lc.unread;
        if (failUnread) throw new Divergence('expect.item (the last declared claim) is read at the plan end', { item: c.expected, step: c.from, last: c.last }, 'unreadable: the plan ends off a quiet frontier', { keys: ['item'], endRead: true });
        st.unverified.push({ step: c.from, last: c.last, key: 'item', expected: c.expected, why: 'the last declared claim: the plan ends off a quiet frontier, the hands cannot be read by touch' });
      } else if (lc) throw new Divergence('expect', { item: lc.expected }, { item: lc.got }, { keys: ['item'], endRead: true, deferredFrom: lc.from, last: lc.last });
    } catch (e) {
      return fail(res, steps.length, 'end', e, t0);
    }
    res.unverified = st.unverified.slice(); // [TXF] always present ([] = every claimed change and the last claim were read)
    res.verified = st.verified.slice();
    res.ms = Date.now() - t0;
    res.taps = st.stats.taps - stats0.taps;
    res.drags = st.stats.drags - stats0.drags;
    res.pageErrors = st.errors.slice();
    res.f6 = st.f6Log.slice(); // [TXF] F6-assisted release QTEs (pre-fill %, finger used or not): port artefacts, not gesture wins
    return res;
  }
  async function fail(res, i, kind, e, t0, step) {
    let ds = {};
    try { ds = await dsOf(); } catch { /* page gone */ }
    const isDiv = e instanceof Divergence;
    return {
      ok: false,
      step: i,
      a: kind,
      planStep: step || null,
      expected: isDiv ? e.expected : 'no error',
      got: isDiv ? e.got : String(e && e.message ? e.message : e).slice(0, 300),
      what: isDiv ? e.what : 'unexpected-error',
      extra: isDiv ? e.extra : { stack: String(e && e.stack ? e.stack : e).split('\n').slice(0, 4).join(' | ') },
      oracle: oracleSnapshot(ds),
      steps: res.steps,
      startAt: res.startAt,
      path: res.path.concat(Number.isInteger(st.pathLen) && ds.rop6Cross !== undefined ? crossOf(ds).slice(st.pathLen) : []), // + the failing step's fires
      trace: st.trace.slice(-24),
      inputs: st.inputs.slice(-24),
      ms: Date.now() - t0,
      pageErrors: st.errors.slice(),
      f6: st.f6Log.slice(),
      unverified: st.unverified.slice(),
      verified: st.verified.slice(),
    };
  }

  return {
    mode,
    page,
    base,
    state: st,
    // boot
    bootPage, titleToHub, hubToEpisode, bootFromSave, bootFromBlock, bootFromMenuRow, bootFromStart, consoleClearAll, startMissionRow, switchEpisodeTab, neutralPage, snapshotStorage, restoreStorage,
    // plan
    run, execStep, checkExpect, settlePlayerWait, verifyPendingItem,
    // generic legs
    drain, awaitQuiet, winQte, advanceOnePrint, poke, ensureCast, choosePoint, panBy,
    readHands, openInven, closeInven, armItem, passItem, mergeItems, menuRow, playMinigame,
    // primitives + oracle
    tap, drag, dragPath, oracle: readOracle, ds: dsOf, fireSeq, fireAfter, poll, sleep, note, takeCross,
    get errors() { return st.errors; },
    get stats() { return st.stats; },
    get cam() { return st.cam.slice(); },
  };
}
