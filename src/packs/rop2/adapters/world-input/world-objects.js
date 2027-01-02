// @ts-check
/**
 * Pack-2 host world input — World show-map, sprite definitions and the placed-object scan list.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { ROP2_EVENT_NONE } from '../../domain/cursor.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { spriteResourceNames } from '../../presentation/render/room.js';
import { parseSpriteRecord, resolvePlacedSpriteCollision } from '../../presentation/render/sprite.js';
import { ROP2_FALLBACK_POLICY } from './shared.js';

/**
 * Native hide rule (Cursor_checkObject ani phase @ 0x30950): kind-3 records
 * with entry[0x0a]==0 are skipped — hidden sprites are untappable. The VM
 * reduces op36 (Objects_setShow via EventMgr_setObjScript @ 0x3f01c/@ 0x3ae14:
 * kind u8 [0xe], index s8 [0xf], show==1 [0x10]) to objScript effects, so the
 * host folds them here — last write wins per kind-3 index (list position, same
 * convention as pack 3), default visible (loader default). The list cache
 * busts when the effect bank grows, so a mid-room hide/show applies to the
 * next tap instead of sticking stale.
 * @param {any} session
 * @returns {Map<string, boolean>}
 */
export function buildRop2WorldShowMap(session) {
  const show = new Map();
  if (session.objShow instanceof Map) {
    for (const [k, v] of session.objShow.entries()) show.set(k, v === 1);
    return show;
  }
  try {
    const effects = session.effects ?? [];
    let startIdx = 0;
    for (let idx = effects.length - 1; idx >= 0; idx -= 1) {
      if (effects[idx]?.type === 'mapEnter') {
        startIdx = idx;
        break;
      }
    }
    for (let idx = startIdx; idx < effects.length; idx += 1) {
      const fx = effects[idx];
      if (fx?.type !== 'objScript' || fx?.opcode !== 36) continue;
      const ops = fx.operands ?? [];
      if (!Number.isInteger(ops[0]) || !Number.isInteger(ops[1]) || !Number.isInteger(ops[2])) continue;
      const kind = ops[0] & 0xff;
      const index = ops[1] >= 0x80 ? ops[1] - 0x100 : ops[1]; // ldrsb [0xf]
      show.set(`${kind}:${index}`, (ops[2] & 0xff) === 1);
    }
  } catch { /* expected: show fold is best-effort; unknown shapes stay visible */ }
  return show;
}

/**
 * @param {any} c
 * @param {any} colObj
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
export function resolveRop2WorldObjRect(c, colObj) {
  if (!colObj) return { x: 0, y: 0, w: 0, h: 0 };
  if (colObj.colX === -1 && (colObj.colY !== 0 || colObj.colW !== 0 || colObj.colH !== 0)) {
    const patched = c.patchPolicy && applyRoP2Patch(c.patchPolicy, 'ROP2-B17', 'Objects_getEvtObjCol:colx-sentinel', {
      colX: colObj.colX, colY: colObj.colY, colW: colObj.colW, colH: colObj.colH,
    });
    if (patched) return { x: 0, y: 0, w: 0, h: 0 };
  }
  return { x: colObj.colX, y: colObj.colY, w: colObj.colW, h: colObj.colH };
}

/**
 * @param {any} c
 * @param {any[]} raw
 * @param {string} definition
 * @returns {any}
 */
export function readRop2SpriteDef(c, raw, definition) {
  const cache = c.state.art.spriteDefCache;
  let rec = cache.get(definition);
  if (rec !== undefined) return rec;
  const entry = raw.find((item) => item.name === definition && item.payloadHex);
  rec = entry
    ? parseSpriteRecord(Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: c.patchPolicy ?? ROP2_FALLBACK_POLICY })
    : null;
  cache.set(definition, rec);
  return rec;
}

/**
 * @param {any} c
 * @param {any} scene
 * @param {any[]} raw
 * @param {Map<string, boolean>} showMap
 * @returns {any[]}
 */
export function buildRop2WorldObjList(c, scene, raw, showMap) {
  const motions = c.rop2.session.game.spriteMotions ?? {};
  const list = [];
  for (const [i, placed] of (scene?.sprites ?? []).entries()) {
    // No 0x8000 flag: the record still loads with id -999 (@ 0x6e17c) and is
    // scan-tested in order (current-motion box + shown) — it shadows later
    // hotspots (@ 0x30a24) instead of being skipped.
    const eventId = Number.isInteger(placed.eventId) ? placed.eventId : ROP2_EVENT_NONE;
    const { definition } = spriteResourceNames(placed.resourceId);
    const rec = readRop2SpriteDef(c, raw, definition);
    const act = Number.isInteger(motions[i]) ? motions[i] : 0;
    const shownVal = showMap.get(`3:${i}`);
    const shown = shownVal !== undefined ? shownVal : true;
    const col = shown !== false
      ? resolvePlacedSpriteCollision(rec, act, eventId, c.patchPolicy ?? ROP2_FALLBACK_POLICY)
      : (rec?.collision?.[act] ?? null);
    list.push({
      x: placed.x, y: placed.y, eventId, enabled: shown !== false,
      // ORIGINAL-BUG P2-S19-11: a later sprite cell's colX=-1 keeps the earlier Y/W/H and still blocks.
      rect: resolveRop2WorldObjRect(c, col),
    });
  }
  return list;
}

/**
 * The ani (Cursor_checkObject 0x308e8 kind-3) scan list: EVERY placed sprite
 * in list order — a record WITHOUT the 0x8000 event flag still loads with id
 * -999 (Objects_loadObject @ 0x6e17c) and shadows later hotspots in the ordered
 * scan (@ 0x30a24) — each with `rect` resolved through
 * src/render/rop2/sprite.js record.collision[action] — SP_getColX/Y/W/H
 * 0x719e0 read the CURRENT motion: the VM's LIVE kind-3 action
 * (game.spriteMotions[i], written by op33/Objects_setMotion @ 0x6d2b4, loader
 * default 0 - Objects_loadObject 0x6e1cc). Every sprite pickup consumes its
 * hotspot this way (the post-pickup action's box is empty); pinning action 0
 * kept consumed hotspots live for re-taps. A record without a collision TABLE
 * (no table / out-of-range action) keeps a zero-size rect; the loaded tuple
 * itself is used VERBATIM, including colX -1 (native Objects_getEvtObjCol
 * kind3 @ 0x6d518 returns SP_getColX/Y/W/H @ 0x719e0-0x71a1c without a sentinel
 * test, and Cursor_checkObject @ 0x309d0 still tests that ghost box). (The room
 * planner still draws action 0 - renderer-owned; see the acquire-once DIFF.)
 * @param {any} c
 * @returns {any[]}
 */
export function rop2WorldObjects(c) {
  const session = c.rop2.session;
  const mapId = session.mapId;
  const fxLen = Array.isArray(session.effects) ? session.effects.length : 0;
  const ani = c.state.world.ani;
  if (ani && ani.mapId === mapId && ani.fxLen === fxLen) return ani.list;
  const scene = c.rop2.pack2.scenario.byScene.get(mapId);
  const raw = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  const showMap = buildRop2WorldShowMap(session);
  const list = buildRop2WorldObjList(c, scene, raw, showMap);
  c.state.world.ani = { mapId, fxLen, list };
  return list;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function rop2WorldData(c) {
  const g = c.rop2.session.game;
  return {
    doors: g.doors ?? [],
    objects: rop2WorldObjects(c),
    zones: (g.zones ?? []).map(/** @param {any} z @param {any} idx */ (z, idx) => {
      const show = c.rop2.session.objShow?.get(`4:${idx}`);
      return show !== undefined ? { ...z, enabled: show === 1 } : z;
    }),
    edgeMap: g.edgeMap ?? [],
    policy: c.patchPolicy ?? ROP2_FALLBACK_POLICY,
  };
}
