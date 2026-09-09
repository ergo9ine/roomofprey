/** GAME-PACK 2 (RoP2) sprite resource index (`SP_loadSprite @0x72440`).
 *
 * RoP2 replaced the RoP1 `os/_SPR_ANI` header/frame grammar entirely: the
 * RoP1 grammar matches 0 of 351 RoP2 definitions
 * (`.analysis/rop2/assets/sprites.json` `rop1GrammarExact: 0`). The new model
 * pairs image containers `ino/IMG_NO_%d` (242) with definition containers
 * `sno/SPR_NO_%d` (242), plus overlay `iao/sao` (51) and cursor `ic` (58).
 *
 * The frame/part grammar is RESOLVED and byte-exact (351/351 to EOF,
 * `.analysis/rop2/spec-sprites/sprite-grammar.md`), and the render semantics
 * live in `src/render/rop2/sprite.js` (motion tick rule, SP_drawSprite cell
 * addressing and the part composite). This module indexes the corpus and the
 * definition->image pairing used by that renderer.
 */

/** Build a name→record index of the RoP2 sprite corpus. */
export function loadRoP2Sprites(spritesJson) {
  if (!spritesJson || spritesJson.format !== 'roomofprey2-sprite-audit-v1'
    || !Array.isArray(spritesJson.sprites)) {
    throw new Error('rop2 sprites: unexpected sprites.json format');
  }
  if (Number.isInteger(spritesJson.spriteCount) && spritesJson.spriteCount !== spritesJson.sprites.length) {
    throw new Error('rop2 sprites: sprite count mismatch');
  }
  const byName = new Map();
  const containers = [];
  const definitions = [];
  for (const sprite of spritesJson.sprites) {
    if (!sprite || typeof sprite.name !== 'string') continue;
    if (byName.has(sprite.name)) throw new Error(`rop2 sprites: duplicate ${sprite.name}`);
    byName.set(sprite.name, sprite);
    if (sprite.kind === 'image-container') containers.push(sprite.name);
    else if (sprite.kind === 'definition') definitions.push(sprite.name);
  }
  return {
    raw: spritesJson,
    byName,
    containerCount: containers.length,
    definitionCount: definitions.length,
    // RoP1 grammar is known to fail on RoP2 defs; expose it as a canary.
    rop1GrammarExact: spritesJson.rop1GrammarExact ?? 0,
  };
}

/**
 * Paired container names for a placed-sprite resource id. `ino/IMG_NO_%d` is
 * the image container, `sno/SPR_NO_%d` the definition; the id→pair is a
 * proven naming scheme, but WHICH frames/parts to draw awaits the grammar.
 */
export function spritePair(id) {
  const pad = String(id).padStart(2, '0');
  return { image: `ino/IMG_NO_${pad}`, definition: `sno/SPR_NO_${pad}` };
}

/** GbmImage child stride inside an image container (`images[b0&0x1F] + child*16`,
 * SP_drawSprite @0x72294 `lsl r3, child, #4`). */
export const IMAGE_CHILD_STRIDE = 16;

/** Byte address of a part's child record inside its paired container. */
export function imageChildAddress(child) {
  if (!Number.isInteger(child) || child < 0) throw new RangeError('rop2 sprites: bad child index');
  return child * IMAGE_CHILD_STRIDE;
}

/** Definition family -> paired image family (`SP_loadSprite` caller pairing,
 * spec §3): sno↔ino, sao↔iao, s↔i; `ic` containers are image-only (cursor). */
export function imageOfDefinition(name) {
  const match = /^(sno|sao|s)\/SPR_(.+)$/.exec(name);
  if (!match) return null;
  const fam = { sno: 'ino', sao: 'iao', s: 'i' }[match[1]];
  return `${fam}/IMG_${match[2]}`;
}

/**
 * Overlay binding for one placement entry of the three 5B object lists
 * (`objects.default/top/bottom` — all three feed the same kind-1 table,
 * Objects_loadObject list loop 0x6dd70). The entry byte IS the absolute AO
 * id: the placement desc stores `byte - 1` (0x6dd8c-0x6dd90 `sub r2,r2,#1;
 * strh r2,[r5,#4]`) and Objects_drawObject kind 1 looks up the room's
 * overlay pool by that id, where the pool record at index k carries
 * `imageResources[k] - 1` (0x6dc7c-0x6dcac `sub r4,ip,#1; strh r4,...`).
 * So AO name index = byte - 1, and the byte must PRESENT in `imageResources`
 * (the pool list) for the id to resolve; byte 0 is "none" (0x6dd58/0x6dc80
 * skip). The placement byte is NOT an index into `imageResources`.
 * Returns null for none/unresolvable — the caller must fail closed, mirroring
 * that nothing is ever drawn for those placements.
 */
export function overlayNamesForPlacement(idByte, imageResources) {
  if (!Number.isInteger(idByte) || idByte <= 0) return null;
  if (!Array.isArray(imageResources) || !imageResources.includes(idByte)) return null;
  const pad = String(idByte - 1).padStart(2, '0');
  return { definition: `sao/SPR_AO_${pad}`, container: `iao/IMG_AO_${pad}` };
}

/** Index the byte-verified `sprites-parsed.json` corpus
 * (`.analysis/rop2/spec-sprites/`, 351 exact-EOF definitions + 109 image
 * containers). Provides the definition→paired-image binding manifest used by
 * `src/render/rop2/sprite.js` frame commands. */
export function loadRoP2ParsedSprites(parsedJson, manifestJson = null) {
  if (!parsedJson || parsedJson.format !== 'roomofprey2-sprites-parsed-v1'
    || !Array.isArray(parsedJson.sprites)) {
    throw new Error('rop2 sprites: unexpected sprites-parsed.json format');
  }
  const byName = new Map();
  for (const def of parsedJson.sprites) {
    if (!def || typeof def.name !== 'string') continue;
    if (byName.has(def.name)) throw new Error(`rop2 sprites: duplicate ${def.name}`);
    if (def.pairedImage !== imageOfDefinition(def.name)) {
      throw new Error(`rop2 sprites: pairing mismatch for ${def.name}`);
    }
    byName.set(def.name, def);
  }
  const containers = new Map();
  for (const cont of parsedJson.containers || []) {
    if (cont && typeof cont.name === 'string') containers.set(cont.name, cont);
  }
  // `ino`/`i` containers live in the full asset manifest (the parsed dump only
  // lists the 109 image-only iao/ic containers); optional, for child counts.
  const manifestByName = new Map();
  if (manifestJson && Array.isArray(manifestJson.records)) {
    for (const rec of manifestJson.records) {
      if (rec && typeof rec.name === 'string') manifestByName.set(rec.name, rec);
    }
  }
  return {
    raw: parsedJson,
    byName,
    containers,
    definitionCount: byName.size,
    parsedExact: parsedJson.summary?.parsedExact ?? 0,
    pairedImageOf(definitionName) {
      const def = byName.get(definitionName);
      return def ? def.pairedImage : null;
    },
    /** Child count of a paired image container, or null when the container
     * bytes are not indexed here (raw extraction keeps it in the VFS). */
    containerChildCount(containerName) {
      const cont = containers.get(containerName);
      if (cont && Number.isInteger(cont.imageCount)) return cont.imageCount;
      const rec = manifestByName.get(containerName);
      return rec && Array.isArray(rec.imageIds) ? rec.imageIds.length : null;
    },
  };
}
