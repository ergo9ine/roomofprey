/**
 * rop6-solve / hands — the INPUT a player must make to win (or leave) a
 * quick-time or a minigame, derived from the model's OWN data, then played
 * through the public facade verbs (`qteTouch`, `minigameInput`, `tick`).
 *
 * TRAP 4 (nothing wins itself): no hand here ever calls a resolve verb
 * (`resolveQte/resolveMinigame/resolveTalent`) or sets a verdict; every hand
 * feeds presses / digits / rolls / drags and lets the committed model JUDGE.
 * A hand that does not make the model release the park reports `inert` and
 * the caller treats the branch as dead BY NAME — never a fiat win.
 *
 * The recipes mirror the ones `scripts/rop6-route-verify.mjs` drives (which
 * are pinned by its own test) and the finger routes MG1/PP play in the
 * browser; what the solver ADDS is the DSL description of the input
 * (`kind` + `input`) so the touch executor can replay the same play with a
 * finger. Key material comes from the same bytes the game compares against
 * (keypad digit string, roll wheels, dial bytes): it is the puzzle's answer,
 * read where the engine reads it, not a shortcut around the judge.
 */

import { roP6ScratchDabPoints } from '../../../src/packs/rop6/core/minigames/scratch.js'; // [p6-C24] dab counting mirrors the model's subdivision

const KEYPAD_ID = (c) => (c === '*' ? 10 : c === '#' ? 11 : Number(c));

// Strict-edge box overlap, the CheckCollision_BoxToBox @0x1a20e8 shape the
// lockpick model judges with (zero boxes never overlap).
const xov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
const yov = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;

/** DSL kind for a live minigame model (`keypad` splits by skin variant). */
export function minigameDslKind(game, variant) {
  switch (game) {
    case 'rollNumber': return 'roll';
    case 'keypad': return variant === 'type2' ? 'type2' : variant === 'morse' ? 'morse' : 'keypad';
    case 'passDecode': return 'passDecode';
    case 'dialLock': return 'dial';
    default: return game; // lockpick | scratch | jigsaw
  }
}

// ---------------------------------------------------------------------------
// MINIGAMES (run as `loop.minigameInput(fn)`: `this` = the model state)
// ---------------------------------------------------------------------------

function lockpickWin() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.read !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick(); // intro mode 4 -> play on the 11th tick
  if (st.read().mode !== 0 || typeof st.press !== 'function') return;
  const r0 = st.read();
  const fb = r0.pickFat;
  const pressX = Math.floor(fb.x + fb.w / 2);
  const pressY = Math.floor(fb.y + fb.h / 2);
  const grabbed = st.press(pressX, pressY);
  if (!grabbed || !grabbed.hit) return;
  const off = pressX - r0.pos;
  let touchX = pressX;
  for (let t = 0; t < 6000; t += 1) {
    const r = st.read();
    if (r.mode !== 0) {
      st.tick();
      if (st.verdict().decided) return;
      continue;
    }
    if (r.idx >= r.count) {
      touchX += 25;
      st.dragTo(touchX);
      st.tick();
      continue;
    }
    const pin = r.pins[r.idx];
    const posAfter = (touchX + 2) - off;
    const nb = { x: r.pickThin.x + (posAfter - r.pos), y: r.pickThin.y, w: r.pickThin.w, h: r.pickThin.h };
    if (!(xov(nb, pin.box) && yov(nb, pin.box) && pin.rec7 !== 1)) {
      touchX += 2;
      st.dragTo(touchX);
    }
    st.tick();
  }
}

function dialSolve() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.read !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick();
  const key = Array.isArray(st.key) ? st.key.slice(0, 4) : null;
  if (!key || typeof st.press !== 'function' || typeof st.enter !== 'function') return;
  const count = Number.isInteger(st.count) ? st.count : key.length;
  for (const target of key.slice(0, count)) {
    if (st.read().mode !== 0) break;
    st.press();
    const goal = target & 0xff;
    let guard = 0;
    while (st.preview() !== goal && guard++ < 140) {
      if (goal > 49) break; // unreachable wheel (r5 clamp): commit what is shown (the lose leg fires)
      const cur = st.preview();
      const fwd = (((goal - cur) % 50) + 50) % 50;
      const back = (((cur - goal) % 50) + 50) % 50;
      const rem = st.read().angle160;
      st.rotate(fwd <= back ? -7.3 - rem : 7.3 - rem);
    }
    st.enter();
  }
  for (let t = 0; t < 30 && !st.verdict().decided; t += 1) st.tick();
}

function keypadSolve() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.digit !== 'function' || typeof st.enter !== 'function') return;
  st.tick(); st.tick(); // intro mode 3 = 2 ticks
  const key = String(st.key ?? '');
  if (!key) return;
  for (const c of key) {
    const id = KEYPAD_ID(c);
    if (!Number.isInteger(id) || id < 0 || id > 11) return; // untypeable char: the park holds
    st.digit(id);
  }
  st.enter();
  for (let t = 0; t < 75 && !st.verdict().decided; t += 1) st.tick();
}

function passDecodeSolve() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.keyPress !== 'function' || typeof st.enter !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick(); // intro mode 4 = 11 ticks
  const key = Array.isArray(st.key) ? st.key : String(st.key ?? '').split('');
  if (key.length < 3) return;
  for (const c of key.slice(0, 3)) {
    const id = KEYPAD_ID(c);
    if (!Number.isInteger(id) || id < 0 || id > 11) return;
    st.keyPress(id);
  }
  st.enter();
  for (let t = 0; t < 46 && !st.verdict().decided; t += 1) st.tick();
}

function rollSolve() {
  const st = this;
  if (!st.key || typeof st.roll !== 'function') return;
  for (let i = 0; i < st.wheels.length; i += 1) {
    const delta = (st.key[i] - st.wheels[i] + 10) % 10;
    if (delta) st.roll(i, delta);
  }
}

// ---------------------------------------------------------------------------
// SCRATCH — the rub is EARNED against the production area, never invented.
// [p6-C24] The model (src/render/rop6/minigame.js case 'scratch') owns the
// native raster (src/render/rop6/scratch.js): production feeds it the trail
// as area-local press/move points (src/app.js rop6MgTapScratch ->
// scratchPress/scratchMove), it subdivides each segment per the T pool
// constant 17.5 @0x1f9aa4 and stamps the r=35 disk into the two FG tiles,
// completing when the tile-average cleared percent reaches 80. The area is
// read from the shipped form (env.scratchGeometry(): form 10
// m_pnlScratchArea, anchored 363,236,548,300) so the hand rubs the same
// rect a finger rubs; re-rubbing cleared pixels earns nothing.
// ---------------------------------------------------------------------------

export const SCRATCH_MAX_STROKES = 60; // the touch executor's stroke budget (tests/headless/lib/rop6-touch.mjs scratch leg)

/** Stroke `s` of the serpentine rub the touch executor makes (tests/headless/lib/rop6-touch.mjs, scratch leg):
 *  y = area.y + 8 + (s*15) % (area.h - 16), alternating direction, 13 points inset 8 px from the sides. */
export function scratchStroke(area, s) {
  const y = area.y + 8 + ((s * 15) % Math.max(1, area.h - 16));
  const ltr = s % 2 === 0;
  const pts = [];
  for (let k = 0; k <= 12; k += 1) {
    const f = ltr ? k / 12 : 1 - k / 12;
    pts.push({ x: area.x + 8 + (area.w - 16) * f, y });
  }
  return pts;
}

/** Dabs one gesture lays by the native rule the model stamps with
 *  (roP6ScratchDabPoints per segment over the area-local integer points;
 *  informational — the model re-derives them from the fed trail itself). */
export function scratchDabs(area, pts) {
  const local = pts.map((p) => ({ x: Math.trunc(p.x - area.x), y: Math.trunc(p.y - area.y) }));
  let dabs = 0;
  for (let i = 1; i < local.length; i += 1) {
    dabs += roP6ScratchDabPoints(local[i - 1].x, local[i - 1].y, local[i].x, local[i].y).length;
  }
  return dabs;
}

/**
 * Rub the live scratch park gesture by gesture: every stroke is fed as the
 * production press/move stream in area-local px (`minigameInput('scratchPress'/
 * 'scratchMove', ...)`, exactly the production feed), until the model releases
 * the park or `maxStrokes` strokes are spent (`strokes` limits a replay to
 * the plan's recorded count). Returns `{ strokes, dabs }` (dabs = the native
 * dabs those strokes lay, counted by scratchDabs for the record).
 */
export function rubScratch(loop, geom, { maxStrokes = SCRATCH_MAX_STROKES } = {}) {
  let dabs = 0;
  let strokes = 0;
  while (strokes < maxStrokes && loop.verdictState().minigame) {
    const pts = scratchStroke(geom.area, strokes);
    dabs += scratchDabs(geom.area, pts);
    strokes += 1;
    loop.minigameInput('scratchPress', pts[0].x - geom.area.x, pts[0].y - geom.area.y);
    for (let i = 1; i < pts.length; i += 1) {
      loop.minigameInput('scratchMove', pts[i].x - geom.area.x, pts[i].y - geom.area.y);
    }
  }
  return { strokes, dabs };
}

/** Read what the live minigame model exposes (no mutation): game, variant,
 *  key material, whether the model refused to arm. */
export function minigameFacts(loop) {
  const v = loop.verdictState().minigame;
  if (!v) return null;
  let facts = { game: v.game, refused: v.refused ?? null, variant: null, key: null, count: null, maxTries: null };
  loop.minigameInput(function peek() {
    const st = this;
    facts = {
      game: st.game,
      refused: st.refused ?? null,
      variant: st.variant ?? null,
      key: st.key === undefined ? null : (Array.isArray(st.key) ? st.key.slice() : st.key),
      count: st.count ?? null,
      maxTries: st.maxTries ?? null,
    };
  });
  return facts;
}

/**
 * Play the WINNING input of the live minigame through `loop.minigameInput`.
 * Returns `{ ok, kind, input, why? }`; `ok` only when the model itself
 * released the park (it judged the input a win OR fired its script — the
 * caller reads the resulting chain, not this flag, for the verdict).
 * `opts.scratch` is the production scratch geometry (`env.scratchGeometry()`):
 * without it the scratch park is refused BY NAME (no invented area, trap 4).
 */
export function playMinigameWin(loop, opts = {}) {
  const f = minigameFacts(loop);
  if (!f) return { ok: false, why: 'no-minigame' };
  if (f.refused) return { ok: false, why: `minigame-refused:${f.game}:${String(f.refused).slice(0, 60)}`, kind: minigameDslKind(f.game, f.variant) };
  const kind = minigameDslKind(f.game, f.variant);
  let fn = null;
  let input = null;
  switch (f.game) {
    case 'rollNumber': fn = rollSolve; input = Array.isArray(f.key) ? f.key.slice() : null; break;
    case 'keypad': fn = keypadSolve; input = typeof f.key === 'string' ? f.key : null; break;
    case 'passDecode': fn = passDecodeSolve; input = Array.isArray(f.key) ? f.key.join('') : null; break;
    case 'dialLock': fn = dialSolve; input = Array.isArray(f.key) ? f.key.slice(0, f.count ?? 4) : null; break;
    case 'lockpick': fn = lockpickWin; input = null; break;
    case 'scratch': {
      const g = opts.scratch;
      if (!g || !g.area || !(g.area.w > 0) || !(g.area.h > 0)) return { ok: false, why: 'minigame-scratch-no-geometry (the production area is read from form 10: env.scratchGeometry())', kind };
      const rub = rubScratch(loop, g);
      input = { rub: 'serpentine', strokes: rub.strokes, dabs: rub.dabs };
      break;
    }
    default: return { ok: false, why: `minigame-unjudged:${f.game}`, kind };
  }
  if (fn) loop.minigameInput(fn);
  const released = loop.verdictState().minigame === null;
  return released ? { ok: true, kind, input } : { ok: false, why: `minigame-inert:${f.game}`, kind, input };
}

/** The lose/escape input: the cancel button (pending = lose + outro), ticked
 *  through intro (mode===0 gate on keypad/passDecode/dialLock) + outro so the
 *  lose script fires. Lockpick has no cancel. */
export function playMinigameCancel(loop) {
  const f = minigameFacts(loop);
  if (!f) return { ok: false, why: 'no-minigame' };
  const kind = minigameDslKind(f.game, f.variant);
  if (f.game === 'lockpick' || f.game === 'jigsaw') return { ok: false, why: `minigame-no-cancel:${f.game}`, kind };
  const intro = f.game === 'keypad' ? 2 : (f.game === 'passDecode' || f.game === 'dialLock' ? 11 : 0);
  for (let i = 0; i < intro && loop.verdictState().minigame; i += 1) loop.minigameInput('tick');
  loop.minigameInput('cancel');
  for (let i = 0; i < 90 && loop.verdictState().minigame; i += 1) loop.minigameInput('tick');
  const released = loop.verdictState().minigame === null;
  return released ? { ok: true, kind, outcome: 'cancel' } : { ok: false, why: `minigame-cancel-inert:${f.game}`, kind };
}

// ---------------------------------------------------------------------------
// QUICK-TIMES (`loop.qteTouch` = one model tick per call; `tickOnce` = one
// loop frame, used for held/oscillating kinds)
// ---------------------------------------------------------------------------

export function qteFacts(loop) {
  const v = loop.verdictState().qte;
  if (!v) return null;
  const widget = (v.plan || []).find((o) => o.op === 'sprite') || { x: 640, y: 384 };
  return { kind: v.kind, spec: v.spec ?? null, widget: { x: widget.x, y: widget.y }, state: v.state };
}

/** A CURRENT tab-family ring the finger can strike: the first live child in
 *  state CURRENT (QT's device rule, QT1-tabrush.md section 3: APPEAR 11
 *  frames, touches ignored -> CURRENT for `budget` frames -> a touch-DOWN
 *  within 75 design px of the centre = SUCCESS, else TIMEOUT = FAIL;
 *  `tick({press:true,x,y})` queues the down for the NEXT frame tick). */
function currentTabRing(loop) {
  const v = loop.verdictState().qte;
  const kids = v && v.state && Array.isArray(v.state.children) ? v.state.children : [];
  return kids.find((c) => c.name === 'current') ?? null;
}

/** Wait for PG6-30 appear end (phase === 1) and window, press once, and tick through the 30-frame ResultCommon hold. */
function playTimingQteWin(loop, tickOnce, tapAt, live) {
  for (let i = 0; i < 1500; i += 1) {
    const q = loop.verdictState().qte;
    if (!q || (q.state.phase === 1 && q.state.inWindow)) break;
    tickOnce();
  }
  const q = loop.verdictState().qte;
  if (q && q.state.phase === 1 && q.state.inWindow) tapAt(0, 0); // position-free judge (@0x1fbca4); the lift keeps `held` clean
  for (let i = 0; i < 60 && live(); i += 1) tickOnce(); // tick through the 30-frame ResultCommon hold (PG6-30)
}

/** Wait for PG6-30 appear end (phase === 1), press outside window (pos 0), and tick through the 30-frame ResultCommon hold. */
function playTimingQteLose(loop, tickOnce, live) {
  for (let i = 0; i < 60 && live(); i += 1) {
    const q = loop.verdictState().qte;
    if (!q || q.state.phase === 1) break;
    tickOnce();
  }
  if (live()) {
    loop.qteTouch('press', 0, 0);
    loop.qteTouch('release', 0, 0);
  }
  for (let i = 0; i < 60 && live(); i += 1) tickOnce();
}

/** Win recipe per kind; `tickOnce` advances the loop one frame (and lets the
 *  caller account events). Returns `{ ok, kind }`.
 *  [p6-INT5] QX (QX1 §2): the finger is the device touch parser — a TAP is a down + a lift between two
 *  frames, judged by the NEXT frame tick; edges COALESCE (one down per frame), so a burst of presses with
 *  no tick judges once. Every press below is lifted again (route-verify's tapAt), so no pressed point
 *  outlives the hand — a stale held point would pre-fill a later release in the same sim (F6 shape). */
export function playQteWin(loop, tickOnce) {
  const f = qteFacts(loop);
  if (!f) return { ok: false, why: 'no-qte' };
  const { kind, widget } = f;
  const live = () => loop.verdictState().qte !== null;
  const tapAt = (x, y) => { loop.qteTouch('press', x, y); loop.qteTouch('release', x, y); };
  switch (kind) {
    case 'tab': case 'tabRush': {
      // strike every CURRENT ring at its published centre until the model
      // releases (a chain spawns its nodes over time; each press is judged
      // on the next frame, so tap-then-tick every frame)
      for (let i = 0; i < 3000 && live(); i += 1) {
        const ring = currentTabRing(loop);
        if (ring) tapAt(ring.x, ring.y);
        tickOnce();
      }
      break;
    }
    case 'slide': {
      // [p6-INT5] QX: the checkpoint chain (QTEElementSlide @0x200844) — press the first published node,
      // move to nodes[nodesDone] each frame (one node a frame, r = 110·zoom @0x2007d4), lift at the end.
      // (The old press/move/release triple won only the pre-QX any-lift model.)
      let down = false;
      for (let i = 0; i < 2000 && live(); i += 1) {
        const q = loop.verdictState().qte;
        const nodes = q && q.state && Array.isArray(q.state.nodes) ? q.state.nodes : [];
        const n = nodes[q ? q.state.nodesDone : 0];
        if (n) {
          if (!down) { loop.qteTouch('press', n.x, n.y); down = true; } else loop.qteTouch('moved', n.x, n.y);
        }
        tickOnce();
      }
      if (down) loop.qteTouch('release', 0, 0);
      break;
    }
    case 'rush': {
      // [p6-INT5] QX: rush fills on each frame's touch-DOWN inside the circle (@0x1f8180) — tap inside
      // once a frame until the verdict (the old 60-press burst queued a single judged down).
      for (let i = 0; i < 2000 && live(); i += 1) {
        tapAt(widget.x, widget.y);
        tickOnce();
      }
      break;
    }
    case 'release':
      loop.qteTouch('press', widget.x, widget.y); // arms the held point; the loop polls it each frame
      for (let i = 0; i < 2500 && live(); i += 1) tickOnce(); // the clock stands while held inside (@0x1f80c8)
      loop.qteTouch('release', widget.x, widget.y); // [p6-INT5] the lift is new: the held point must not leak into the next QTE
      break;
    case 'timing':
      playTimingQteWin(loop, tickOnce, tapAt, live);
      break;
    default:
      return { ok: false, why: `qte-unjudged:${kind}`, kind };
  }
  return live() ? { ok: false, why: `qte-inert:${kind}`, kind } : { ok: true, kind };
}

/** The lose leg where the model has one (a tab-family ring left alone times
 *  out — QT's device rule, QT1-tabrush.md section 3: an outside press costs
 *  nothing, there is no miss counter; the round-9 "budget burn" never existed
 *  — or a timing miss). Idling is what the route verifier's digit 1 does. */
export function playQteLose(loop, tickOnce) {
  const f = qteFacts(loop);
  if (!f) return { ok: false, why: 'no-qte' };
  const { kind } = f;
  const live = () => loop.verdictState().qte !== null;
  if (kind === 'tab' || kind === 'tabRush') {
    for (let i = 0; i < 3000 && live(); i += 1) tickOnce(); // every ring times out = FAIL; a chain loses at its end
  } else if (kind === 'timing') {
    playTimingQteLose(loop, tickOnce, live);
  } else {
    return { ok: false, why: `qte-no-lose-leg:${kind}`, kind };
  }
  return live() ? { ok: false, why: `qte-lose-inert:${kind}`, kind } : { ok: true, kind, outcome: 'lose' };
}
