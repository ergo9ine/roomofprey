/**
 * rop6-solve / env — the shared, READ-ONLY world every simulation reads.
 *
 * One `createSolveEnv()` boots the real pack-6 data once (script chunks, xlsx
 * tables) through the same `createRoP6Boot` the browser uses; every `Sim`
 * (sim.mjs) then builds its OWN play loop + its OWN flag store over these
 * immutable inputs, so a search can fork by REPLAY without sharing mutable
 * state (the loop/session are closures with no clone verb; replay of public
 * verbs is the only exact fork — 0.2 ms per loop, ~0.15 ms per action).
 *
 * Field records: `blobs/slm.png/1_<index>.bin`, the index from master's ONE
 * resolver (SV3: `createRoP6SlmResolver` over the shipped `0.bin`, track ID —
 * THEATER LoadFieldData @0x2057b0 keys child i by ids[i] @0x2057d6; ids[i] = i
 * to 311, then i + 1, so map id 312 ships no record; the SV1 rule id < 312 ?
 * id : id-1 agreed with it on every id -2..700). Sprite sets: `blobs/sprite.png/1_<setNo>.bin`, loaded lazily
 * for the sprite children of every record the search touches so a sprite
 * object's live tap rect is exact (Sprite::HitTest @0x1adfd4 tests cut-0
 * areas, never the record box).
 *
 * TAPPABILITY is computed here too, once per map, from the same pure hit test
 * the production tap runs (`roP6FieldHitTest`, ContainerBase::HitTest
 * @0x1aaf58 semantics): for every firing uid, the field-space points that
 * really resolve to THAT uid (occlusion by earlier table-order children is
 * honoured). A uid with no such point is device-untappable and never becomes
 * a candidate; a uid whose points lie outside the current camera window needs
 * a pan, and the pan amount is derived from the same MoveField clamp
 * (`clampRoP6Cam`) the `fieldPan` verb applies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, rop6FieldRecord, ROP6_DESIGN_SIZE } from '../../../src/packs/rop6/core/boot.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { createRoP6FieldView, roP6FieldHitTest, roP6FieldSpriteAreas, roP6FieldLiveObject, createRoP6SlmResolver, ROP6_SLM_DIR } from '../../../src/packs/rop6/render/field.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SOLVE_ROOT = path.resolve(HERE, '..', '..', '..');
export const SOLVE_ASSETS6 = path.join(SOLVE_ROOT, 'public', 'assets6');
export const SOLVE_SURFACE = Object.freeze({ width: 1280, height: 768 });

/** The field logical map id -> `slm.png` file index through master's resolver (null: no record — id 312, < 0, > 542). */
export function slmFileIndex(mapNo, resolver) {
  const f = resolver.fileOf(mapNo);
  return f.refusal ? null : f.index;
}

/** MoveField clamp (`clampRoP6Cam` in field.js, @0x1ab964-@0x1ab988). */
export function clampCam(desired, fieldSize, viewSize) {
  const extra = fieldSize > viewSize ? fieldSize - viewSize : 0;
  return Math.min(extra, Math.max(0, desired));
}

/** Screen margin (design px) a tap point must keep from the window edge. */
export const TAP_MARGIN = 6;

export async function createSolveEnv({ assets6 = SOLVE_ASSETS6, surface = SOLVE_SURFACE } = {}) {
  const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(assets6, rel), 'utf8'));
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(assets6, rel)));
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface });
  const tables = boot.tables;

  const sprites = new Map(); // setNo -> parsed sprite set (shared by every loop)
  const spriteMiss = new Set();
  const slmCache = new Map();
  const infoCache = new Map();
  const slmResolver = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(assets6, ROP6_SLM_DIR, '0.bin'))));

  const env = {
    assets6,
    boot,
    tables,
    chunks: boot.chunks,
    surface,
    sprites,
    slmResolver, // master's map id -> slm record resolver (track ID)

    /** Raw field record bytes for a logical map id (null = none ships). */
    slmBytes(mapNo) {
      if (slmCache.has(mapNo)) return slmCache.get(mapNo);
      const idx = slmFileIndex(mapNo, slmResolver);
      const p = idx === null ? null : path.join(assets6, ROP6_SLM_DIR, `1_${idx}.bin`);
      const bytes = p && fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null;
      slmCache.set(mapNo, bytes);
      return bytes;
    },

    /** Load (once) the sprite sets a record's sprite children reference. */
    ensureSprites(bytes) {
      let parsed;
      try { parsed = rop6FieldRecordChildren(bytes); } catch { return; }
      for (const setNo of parsed) {
        if (sprites.has(setNo) || spriteMiss.has(setNo)) continue;
        const p = path.join(assets6, 'blobs', 'sprite.png', `1_${setNo}.bin`);
        if (!fs.existsSync(p)) { spriteMiss.add(setNo); continue; }
        try {
          sprites.set(setNo, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(p)), setNo));
        } catch { spriteMiss.add(setNo); }
      }
    },

    /** Fresh flag store, built exactly like `createRoP6Boot` builds the New
     *  Game store (char arrays sized by SET_13/SET_14, the InitChallenge
     *  newread seed) so a replay starts from the device's own zero. */
    freshGameSwitch() {
      const gs = createRoP6GameSwitch({ charCount: tables?.sheets?.SET_13?.count ?? 0, profileCount: tables?.sheets?.SET_14?.count ?? 0 });
      const s19 = tables?.sheets?.SET_19;
      if (s19 && Number.isInteger(s19.count)) {
        gs.seedChallengeNewread({
          count: s19.count,
          s8at: (r) => new DataView(s19.rows.buffer, s19.rows.byteOffset + r * s19.stride, s19.stride).getInt8(0x14),
        });
      }
      return gs;
    },

    /** The typed mission ladder: the 94 type-0 SET_16 rows (word+8 = the first-script id 1010..1103,
     *  s32@+0xc = the episode). The fire path @0x176422 checks nothing, so type-1 rows never appear. */
    ladder() {
      if (env._ladder) return env._ladder;
      const s16 = tables.sheets.SET_16;
      const rows = [];
      if (s16) {
        for (let i = 0; i < s16.count; i += 1) {
          const dv = new DataView(s16.rows.buffer, s16.rows.byteOffset + i * s16.stride, s16.stride);
          if (dv.getInt8(4) !== 0) continue;
          rows.push({ goalIdx: i, firstScript: dv.getInt32(8, true), epi: dv.getInt32(12, true) });
        }
      }
      env._ladder = rows;
      return rows;
    },

    /**
     * The scratch minigame's production geometry, read from the shipped form the
     * production finger mounts (src/app.js rop6MgMount(ROP6_MG_FORM.scratch = 10) ->
     * blobs/gameui.png/1_9.bin + 0.bin): the ANCHORED m_pnlScratchArea rect
     * (rop6AdjustFormTree, the same adjust app.js applies) — the rect whose
     * origin production subtracts before feeding the model area-local points
     * ([p6-C24] scratchPress/scratchMove; the tiles/quantum live in
     * src/render/rop6/scratch.js, no area total is handed to the model).
     * `{ error }` when the form does not parse (the scratch hand then refuses by name).
     */
    scratchGeometry() {
      if (env._scratchGeom) return env._scratchGeom;
      let g;
      try {
        const dir = path.join(assets6, 'blobs', 'gameui.png');
        const bytes = new Uint8Array(fs.readFileSync(path.join(dir, '1_9.bin')));
        const info = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
        const form = parseRoP6Form(bytes, { formIndex: 9 });
        const el = rop6UiFormElements(bytes, info, form).find((e) => e.name === 'm_pnlScratchArea');
        const a = el ? rop6AdjustFormTree(form, bytes).get(el.offset) : null;
        g = a ? { area: { x: a.x, y: a.y, w: a.w, h: a.h }, source: 'form 10 m_pnlScratchArea (anchored)' } : { error: 'form 10 has no m_pnlScratchArea' };
      } catch (err) { g = { error: String(err?.message ?? err) }; }
      env._scratchGeom = g;
      return g;
    },

    /** The episode-hub entries (the FALSE arm): SET_15 row per episode, hub map =
     *  s16@+0x14 (rows 0..5 = 1,31,69,170,245,322 on the shipped sheet — the same
     *  read as boot.js epiHubMap: `ldrsh r2,[r2,#0x14]` @0x17644e). Entering the
     *  hub is what LISTS an episode's first mission row (epi 1: 31 -> 31002 ->
     *  32 -> 32002 op220 lists goal 120): the hub prologue runs, not a row tap. */
    episodes() {
      if (env._episodes) return env._episodes;
      const rows = [];
      const s15 = tables.sheets.SET_15;
      if (s15) {
        for (let i = 0; i < s15.count; i += 1) {
          const dv = new DataView(s15.rows.buffer, s15.rows.byteOffset + i * s15.stride, s15.stride);
          rows.push({ epi: i, hub: dv.getInt16(0x14, true), type: dv.getInt16(0x00, true) });
        }
      }
      env._episodes = rows;
      return rows;
    },

    /** The script band a record arms (u32@+0x20), or null (no record). */
    recordBand(mapNo) {
      const bytes = env.slmBytes(mapNo);
      if (!bytes) return null;
      try { return rop6FieldRecord(bytes, mapNo).band; } catch { return null; }
    },

    /** Per-map static info: record, tappable points per firing uid, size. */
    fieldInfo(mapNo) {
      if (infoCache.has(mapNo)) return infoCache.get(mapNo);
      const bytes = env.slmBytes(mapNo);
      let info = null;
      if (bytes) {
        env.ensureSprites(bytes);
        try { info = buildFieldInfo(bytes, mapNo, sprites); } catch (err) { info = { mapNo, error: String(err?.message ?? err) }; }
      }
      infoCache.set(mapNo, info);
      return info;
    },
  };
  return env;
}

/** The sprite set numbers of a record (type-3 children) — no session needed. */
function rop6FieldRecordChildren(bytes) {
  const view = createRoP6FieldView(bytes, { fieldNo: -1, viewW: ROP6_DESIGN_SIZE.w, viewH: ROP6_DESIGN_SIZE.h });
  const sets = new Set();
  for (const o of view.objects) if (o.kind === 'sprite' && Number.isInteger(o.setNo)) sets.add(o.setNo);
  return [...sets];
}

function buildFieldInfo(bytes, mapNo, sprites) {
  const rec = rop6FieldRecord(bytes, mapNo); // { fieldNo, band, objects: [{uid, scriptNo}] } (the session's own list)
  const view = createRoP6FieldView(bytes, { fieldNo: mapNo, viewW: ROP6_DESIGN_SIZE.w, viewH: ROP6_DESIGN_SIZE.h, sprites });
  const W = view.header.w;
  const H = view.header.h;
  const tap = new Map(); // uid -> { points: [{x,y}], kind, rects }
  const order = [];
  for (const o of rec.objects) {
    const vo = view.objects.find((x) => x.uid === o.uid);
    if (!vo) continue;
    const rects = vo.kind === 'sprite' ? roP6FieldSpriteAreas(vo, sprites, view.zoom).rects : [vo.real || vo];
    const points = [];
    const seen = new Set();
    const tryPoint = (x, y) => {
      const px = Math.trunc(x);
      const py = Math.trunc(y);
      const k = `${px},${py}`;
      if (seen.has(k)) return;
      seen.add(k);
      const hit = roP6FieldHitTest(view, px, py);
      if (hit && hit.uid === o.uid && hit.fires) points.push({ x: px, y: py });
    };
    for (const r of rects) {
      if (!(r.w > 0 && r.h > 0)) continue;
      tryPoint(r.x + r.w / 2, r.y + r.h / 2);
      const step = 24;
      for (let yy = r.y + 4; yy < r.y + r.h - 3; yy += step) {
        for (let xx = r.x + 4; xx < r.x + r.w - 3; xx += step) tryPoint(xx, yy);
      }
      if (points.length >= 40) break;
    }
    tap.set(o.uid, { uid: o.uid, scriptNo: o.scriptNo, kind: vo.kind, points, rects: rects.map((r) => ({ ...r })) });
    order.push(o.uid);
  }
  return { mapNo, band: rec.band, width: W, height: H, maxCamX: clampCam(Infinity, W, ROP6_DESIGN_SIZE.w), maxCamY: clampCam(Infinity, H, ROP6_DESIGN_SIZE.h), objects: rec.objects.map((o) => ({ ...o })), tap, order };
}

/**
 * Where to tap uid `uid` given the current camera: the screen point (design
 * px) plus the pan (camera displacement, `fieldPan(dx,dy)` args) that makes
 * it visible. Returns null when no hit point exists (device-untappable).
 */
export function planTap(info, uid, cam) {
  const t = info?.tap?.get(uid);
  if (!t || !t.points.length) return null;
  const W = ROP6_DESIGN_SIZE.w;
  const H = ROP6_DESIGN_SIZE.h;
  let best = null;
  for (const p of t.points) {
    // the camera window that shows p with a margin: cam in [p - (W-m), p - m]
    const loX = Math.max(0, p.x - (W - TAP_MARGIN));
    const hiX = Math.min(info.maxCamX, p.x - TAP_MARGIN);
    const loY = Math.max(0, p.y - (H - TAP_MARGIN));
    const hiY = Math.min(info.maxCamY, p.y - TAP_MARGIN);
    if (loX > hiX || loY > hiY) continue;
    const cx = Math.min(hiX, Math.max(loX, cam.x));
    const cy = Math.min(hiY, Math.max(loY, cam.y));
    const cost = Math.abs(cx - cam.x) + Math.abs(cy - cam.y);
    if (!best || cost < best.cost) best = { cost, cx, cy, p };
  }
  if (!best) return null;
  return { pan: best.cost > 0 ? { dx: best.cx - cam.x, dy: best.cy - cam.y } : null, at: { x: best.p.x - best.cx, y: best.p.y - best.cy }, cam: { x: best.cx, y: best.cy } };
}

/**
 * [K-REG] Does the world point (x, y) still resolve to `uid` (firing) through
 * the LIVE hit test — exactly the leg `fieldScreenTap` resolves (boot.js:
 * `roP6FieldTapResolve` with `liveOf`)? fa MF4 runtime retargets (op122 areas)
 * move hit areas without touching the record, so a record-planned point can go
 * stale while the uid stays tappable elsewhere; the solver verifies its static
 * plan through this before trusting it (map 70 uid8 after a dial press).
 */
export function liveHitMatchesUid(view, x, y, uid, live) {
  const hit = roP6FieldHitTest(view, Math.trunc(x), Math.trunc(y), { live });
  return !!hit && hit.uid === uid && hit.fires;
}

/**
 * [p6-INT6] Live tap points for one uid on the LIVE view. fa MF4 runtime
 * retargets (op122 areas, op123 hides) exist only live, never in the record
 * view buildFieldInfo scans — map 6's post-USE-4 plain 6050 tap is uid14's
 * (op122 area), and uid14 has no record points. `live` is the loop's live
 * resolver ((o) => loop.fieldLiveObject(o)): the rects come from the LIVE
 * object (the retargeted motion's cut areas, never the record motion's)
 * and every point is verified through the LIVE hit test, exactly the leg
 * fieldScreenTap resolves (boot.js: roP6FieldTapResolve with liveOf).
 * Without `live` this degrades to the record scan (no runtime areas).
 * Mirrors the record scan point for point (every rect's center + 24-step
 * grid, hit-test verified to the uid with fires, cap 40); the hit test
 * itself gates visibility, frame-draw and eventability, so hidden/
 * non-firing objects yield nothing.
 */
export function liveTapPoints(view, uid, live = null) {
  const o = (view && Array.isArray(view.objects)) ? view.objects.find((x) => x && x.uid === uid) : null;
  if (!o) return [];
  const hasLive = typeof live === 'function';
  const lo = o.kind === 'sprite' && hasLive ? roP6FieldLiveObject(o, live) : o;
  if (lo.visible === false) return [];
  const rects = lo.kind === 'sprite' ? roP6FieldSpriteAreas(lo, view.sprites, view.zoom).rects : [lo.real || lo];
  const points = [];
  const seen = new Set();
  const tryPoint = (x, y) => {
    const px = Math.trunc(x);
    const py = Math.trunc(y);
    const k = `${px},${py}`;
    if (seen.has(k)) return;
    seen.add(k);
    const hit = hasLive ? roP6FieldHitTest(view, px, py, { live }) : roP6FieldHitTest(view, px, py);
    if (hit && hit.uid === o.uid && hit.fires) points.push({ x: px, y: py });
  };
  for (const r of rects) {
    if (!(r.w > 0 && r.h > 0)) continue;
    tryPoint(r.x + r.w / 2, r.y + r.h / 2);
    const step = 24;
    for (let yy = r.y + 4; yy < r.y + r.h - 3; yy += step) {
      for (let xx = r.x + 4; xx < r.x + r.w - 3; xx += step) tryPoint(xx, yy);
    }
    if (points.length >= 40) break;
  }
  return points;
}
