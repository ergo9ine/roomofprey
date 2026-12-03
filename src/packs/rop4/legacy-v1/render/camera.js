/** RoP4 camera-effect PAINT layer (H2 `camera-effect-ops-collapse`).
 *
 *  Reads the camera machine H1 publishes (`src/game/rop4/state4.js
 *  createRoP4CameraFx`, every cell cited there against the guest
 *  `libroomofprey4.arm32`) and turns it into ordered full-screen draw ops.
 *  The native steps `[gctx+0x98]` EVERY frame (`GameFrame::PreRender` tail
 *  `b Camera::ProcCamera @0xa85d8 @0x9688c`; the TickMovie hold arms add the
 *  parked-frame pump `@0x871c4`); the VISUALS ride the map layer the same
 *  way the pack-2/pack-3 engine lanes paint them (`Map::DrawMap @0xa9dfc`
 *  composites the room, then the cover/fade/tone fills land UNDER the UI
 *  pass `@0x96740->@0x94a64` and the dialogue/popup paints). The port's
 *  draw order mirrors that: room composite -> overlays -> wireframe (debug
 *  only) -> dialogue box.
 *
 *  Cell semantics (all from state4.js's cell-by-cell re-read):
 *  - `covered` [+0xc2] and `mapDelete` [+0xcc]: the room (bg + objects) is
 *    NOT drawn (states 5/7 set `covered` at the terminus `@0xa8970-90`;
 *    InitVar clears both per map — the pack-1 `camera+0x4c` precedent).
 *  - Cover ramp (states 5/6/7/8, countdown [+0xbc], step [+0xbb], kind
 *    [+0xc0]): the mid-ramp is a documented src-over black wipe (the native
 *    walks per-line bands; exact TERMINALS: cleared -> no overlay, covered
 *    -> full black). The walk start is paint-side memory (the VM does not
 *    bank [D+0x16..0x1c] render cells — H1's disclosed zero-delta shape).
 *  - Fade (state 13, `SetFadeInOut @0xa7608`): `fadePct` [+0xe8] 0..100 is
 *    the overlay alpha, `fadeColor` [+0xe4] word = `s8(t1)==0 ? 0xff000000
 *    : 0x00ffffff` `@0xa7680-8c` (low 24 bits carry the RGB), `fadeDark`
 *    [+0xd3] is the persistent post-fade latch.
 *  - Tone (state 15, `SetToneAlpha @0x76c8`): `toneActive` [+0xd4] gates,
 *    `toneCur` [+0xd6] s16 walks to `toneTarget` [+0xe0], alpha = cur/100,
 *    colour `toneColor` [+0xdc].
 *  - Shake (state 4 / shake-move 17): `shakeX`/`shakeY` [+0xb8/+0xb9] s8
 *    offset the ROOM layer (the reticle/timers are screen-fixed).
 *  - Zoom (states 9/10): [+0xc8] stores a zoom-target ID (`@0xa7470`) and
 *    the level->scale table is render-side (unaudited) — MODEL-ONLY, the
 *    paint draws nothing for it (a guessed scale would be as wrong as no
 *    scale; the flag is reported).
 *  - Flash (`flashMode` [+0xba], no ProcCamera state — the fail-closed op
 *    family): MODEL-ONLY, no paint arm is claimed.
 *
 *  Pure: cells in, frozen plan out; the executor writes only solid fills.
 */

const S8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;

function clamp01(a) {
  return a < 0 ? 0 : a > 1 ? 1 : a;
}

/** 24-bit view of the native colour words (0xff000000 -> black, 0x00ffffff
 *  -> white; the low 24 bits carry the RGB the native feeds the blend). */
export function rop4CameraColor24(word) {
  const w = (word >>> 0) & 0xffffff;
  // The MX words store RGB with the ALPHA byte first: 0x00ffffff = white,
  // 0xff000000 = black. Native `DrawFillRectBlendingAlphaRGB @0x9c970` takes
  // the packed word directly; the port maps the low 24 bits as BGR-of-word
  // = same value here (black and white are byte-symmetric) — non-symmetric
  // tones ride [0xdc] verbatim and report `colorWord` for the audit.
  return { r: w & 0xff, g: (w >> 8) & 0xff, b: (w >> 16) & 0xff };
}

/**
 * Build the per-frame camera paint plan.
 * @param {object|null} fx `session.game.cameraFx4` (H1's published mirror).
 * @param {{w:number,h:number}} view live display halves (never baked).
 * @param {object} [walk] paint-side ramp memory `{coverStart}` — MUTATED:
 *   latches the countdown start the first frame a cover state is observed
 *   and clears it when no cover state is live (the focusCounter310
 *   precedent in boot's effect-CG hook).
 */
export function planRoP4CameraPaint4(fx, view, { walk = { coverStart: null } } = {}) {
  if (!view || !Number.isInteger(view.w) || !Number.isInteger(view.h) || view.w <= 0 || view.h <= 0) {
    throw new RangeError(`rop4 camera paint: live view {w,h} required, got ${JSON.stringify(view)}`);
  }
  const overlays = [];
  if (!fx || typeof fx !== 'object') {
    walk.coverStart = null;
    return Object.freeze({
      active: false, hidesRoom: false, shake: { x: 0, y: 0 }, overlays,
      modelOnly: Object.freeze(['zoom @0xa7434 (target-id cells, no level table)', 'flash +0xba (no ProcCamera state arms the op family)']),
    });
  }
  const state = S8(fx.state | 0);
  const covered = (fx.covered | 0) !== 0;
  const mapDelete = (fx.mapDelete | 0) !== 0;
  const hidesRoom = covered || mapDelete;
  if (mapDelete) {
    overlays.push(Object.freeze({ kind: 'mapDelete', exact: true, colorWord: 0x000000, alpha01: 1 }));
  } else if (covered) {
    overlays.push(Object.freeze({ kind: 'covered', exact: true, colorWord: 0x000000, alpha01: 1 }));
  } else if (state >= 5 && state <= 8) {
    const count = S8(fx.count | 0);
    if (walk.coverStart === null) walk.coverStart = count;
    const start = Math.max(1, walk.coverStart);
    const growing = state === 5 || state === 7; // 5/7 set `covered` at the terminus
    const frac = clamp01(growing ? (start - count) / start : count / start);
    if (frac > 0) {
      overlays.push(Object.freeze({
        kind: 'cover', exact: false, colorWord: 0x000000, alpha01: frac,
        walk: { state, kind: fx.kind | 0, step: fx.step | 0, count, start },
      }));
    }
  } else {
    walk.coverStart = null;
  }
  if (state === 13 || (fx.fadeDark | 0) !== 0) {
    const pct = Math.max(0, Math.min(100, fx.fadePct | 0));
    const color = rop4CameraColor24(fx.fadeColor | 0);
    if (pct > 0) {
      overlays.push(Object.freeze({
        kind: 'fade', exact: pct >= 100, color, colorWord: (fx.fadeColor >>> 0), alpha01: clamp01(pct / 100),
        latched: (fx.fadeDark | 0) !== 0 && state === 0 ? 'fadeDark' : 'walk',
      }));
    }
  }
  if ((fx.toneActive | 0) !== 0) {
    const cur = Math.max(0, Math.min(100, (fx.toneCur | 0) & 0xffff));
    const color = rop4CameraColor24(fx.toneColor | 0);
    if (cur > 0) {
      overlays.push(Object.freeze({
        kind: 'tone', exact: cur >= 100, color, colorWord: (fx.toneColor >>> 0), alpha01: clamp01(cur / 100),
      }));
    }
  }
  return Object.freeze({
    active: true,
    hidesRoom,
    shake: Object.freeze({ x: S8(fx.shakeX | 0), y: S8(fx.shakeY | 0) }),
    overlays,
    modelOnly: Object.freeze(['zoom @0xa7434 (target-id cells, no level table)', 'flash +0xba (no ProcCamera state arms the op family)']),
  });
}

/** Execute the planned overlays on the 2d context AFTER the room
 *  `putImageData` and BEFORE the host chrome/dialogue paints (native layer
 *  order: map layer under the UI pass). Solid full-screen fills at the
 *  planned alpha; a zero-alpha op writes nothing. Returns the receipts. */
export function paintRoP4CameraOverlays(ctx2d, plan, view) {
  const done = [];
  for (const op of plan?.overlays ?? []) {
    if (!(op.alpha01 > 0)) { done.push({ overlay: op.kind, painted: false }); continue; }
    const c = op.color ?? rop4CameraColor24(op.colorWord ?? 0);
    ctx2d.save();
    ctx2d.globalAlpha = clamp01(op.alpha01);
    ctx2d.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
    ctx2d.fillRect(0, 0, view.w, view.h);
    ctx2d.restore();
    done.push({ overlay: op.kind, painted: true, alpha01: op.alpha01 });
  }
  return Object.freeze(done);
}
