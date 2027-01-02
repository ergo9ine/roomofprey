// @ts-check
/** ROP1 kind5 draw order, separate from local-slot/hit-test order.
 * loadResource 0x50a60..74 -> addNodes 0x4d1f4/200 inserts then sorts
 * signed node Y (+2). New equal-Y nodes scan past existing equals, so
 * ties retain definition/load order. drawMap follows next(+0x18) and
 * reads CURRENT coordinates without sorting moved objects again.
 * All placed kind5 resources, including NPC art, share this one order.
 * Other object kinds/layers and other packs are not reordered here.
 */
export function nativePlacedSpriteOrder(/** @type {any} */ sprites, /** @type {any} */ definitions) {
  if (!Array.isArray(sprites) || !Array.isArray(definitions)) {
    throw new TypeError('native placed order: sprite and definition arrays required');
  }
  const ordered = sprites.map((item) => {
    const index = item?.index;
    const initialY = Number.isInteger(index) && index >= 0 ? definitions[index]?.y : undefined;
    // Parsed map records may retain the original unsigned16 word. The
    // native comparison is ldrsh, never unsigned or current moved Y.
    if (!Number.isInteger(initialY) || initialY < -32768 || initialY > 65535) {
      throw new TypeError('native placed order: original signed16 Y required for local slot');
    }
    return { item, initialY: (initialY << 16) >> 16 };
  });
  ordered.sort((a, b) => a.initialY - b.initialY || a.item.index - b.item.index);
  return ordered.map(({ item }) => item);
}
