/** Map layout records from public/assets/maps.json (audit of mf/_FILE_M_*).
 *
 * Proven resolutions (checked against the extraction manifest):
 * - background image: mt/_IMG_M_{imageId:02d} (map imageIds cover 0..35 and
 *   the catalog holds mt/_IMG_M_00.._35).
 * - map sprites: resourceId is global, always listed in spriteResources,
 *   and resolves to os/_SPR_ANI_{id:02d} (all 108 exist, ids 0..107).
 * - doors/objects: resourceIndex indexes the map imageResources array.
 *   Every map carries imageResources [0], so positions are exact but the
 *   object art mapping is UNPROVEN (native loadObject pairing still under
 *   analysis); objects/doors are exposed as positioned markers, never
 *   guessed art.
 * - opening: NEW GAME starts at map 105 (0x69), never map 0
 *   (NewGame_KeyPressed 0x5a328, LoadFrame_Process 0x4d868).
 */

export const OPENING_MAP_ID = 105;
export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;

const pad2 = (id) => String(id).padStart(2, '0');

export function loadMaps(json) {
  if (!json || json.format !== 'roomofprey-map-audit-v1' || !Array.isArray(json.maps)) {
    throw new Error('maps: unexpected audit format');
  }
  if (json.mapCount !== json.maps.length) throw new Error('maps: count mismatch');
  const byId = new Map();
  for (const map of json.maps) {
    if (map.consumedBytes !== map.byteLength) {
      throw new Error(`maps: ${map.path} has unparsed bytes`);
    }
    if (byId.has(map.id)) throw new Error(`maps: duplicate id ${map.id}`);
    byId.set(map.id, map);
  }
  return byId;
}

export function backgroundName(map) {
  return `mt/_IMG_M_${pad2(map.imageId)}`;
}

/**
 * Native initial-background resolution (loadMapImage 0x50494): explicit
 * table only — 8 -> raw 12 horizontal flip, 9 -> raw 11 horizontal
 * flip, 23 -> raw 18 horizontal + vertical flip (180-degree rotation,
 * geometry unchanged). Every other id loads its literal raw image
 * untransformed. Raw replacements (condition 4 / opcode 26,
 * Map_changeMapImg) are ALWAYS literal and untransformed with geometry
 * untouched — never apply this table to them.
 */
export const INITIAL_BG_RESOLUTION = Object.freeze({
  8: Object.freeze({ raw: 12, flipH: true, flipV: false }),
  9: Object.freeze({ raw: 11, flipH: true, flipV: false }),
  23: Object.freeze({ raw: 18, flipH: true, flipV: true }),
});

export function resolveInitialBg(imageId) {
  const rule = INITIAL_BG_RESOLUTION[imageId];
  if (rule) return { raw: rule.raw, flipH: rule.flipH, flipV: rule.flipV };
  return { raw: imageId, flipH: false, flipV: false };
}

export function spriteName(id) {
  return `os/_SPR_ANI_${pad2(id)}`;
}

export function objectImageName(id) {
  return `o/_IMG_ANI_${pad2(id)}`;
}

/** Resolve a map against catalog names; art gaps stay explicit nulls. */
export function resolveMapAssets(map, catalogNames) {
  const warnings = [];
  const has = (name) => catalogNames.has(name);
  const background = backgroundName(map);
  if (!has(background)) warnings.push(`missing background ${background}`);

  const objects = {};
  for (const layer of ['default', 'top', 'bottom']) {
    objects[layer] = map.objects[layer].map((object) => {
      const list = map.imageResources;
      const imageId = object.resourceIndex < list.length ? list[object.resourceIndex] : null;
      return {
        x: object.x, y: object.y, resourceIndex: object.resourceIndex,
        image: imageId === null ? null : objectImageName(imageId),
        // Positions are exact; art pairing awaits native loadObject proof.
        artProven: false,
      };
    });
  }
  const doors = map.doors.map((door) => {
    const list = map.imageResources;
    const imageId = door.resourceIndex < list.length ? list[door.resourceIndex] : null;
    return {
      x: door.x, y: door.y, eventId: door.eventId,
      resourceIndex: door.resourceIndex,
      image: imageId === null ? null : objectImageName(imageId),
      artProven: false,
    };
  });
  const sprites = map.sprites.map((sprite) => {
    const name = spriteName(sprite.resourceId);
    if (!map.spriteResources.includes(sprite.resourceId)) {
      warnings.push(`sprite ${sprite.resourceId} not listed in ${map.path}`);
    }
    if (!has(name)) warnings.push(`missing sprite ${name}`);
    return {
      x: sprite.x, y: sprite.y, eventId: sprite.eventId,
      resourceId: sprite.resourceId, sprite: name,
    };
  });
  return { background, objects, doors, sprites, warnings };
}
