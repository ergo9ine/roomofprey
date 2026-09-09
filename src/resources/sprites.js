/** Sprite definitions from public/assets/sprites.json (never ARM execution).
 *
 * Grammar (native evidence in scripts/inspect_sprites.py):
 * - plain: 4 direction blocks per frame; direction = partCount + parts.
 * - collision: per direction, collisionA/B boxes then partCount + parts.
 * - part = {flags, image, x, y}; x/y are signed byte offsets added to the
 *   sprite origin. flags are ignored by the native normal/alpha renderer.
 * - sequences are 0-based, directions are 1-based at runtime, and a
 *   negative or out-of-range frame resets to 0 (SS_DrawSpriteFrame).
 * - part.image indexes the paired image group in group order, 0-based
 *   (title s/RCT uses 0..2 against the 7 s/RMT children).
 */

export function loadSprites(json) {
  if (!json || json.format !== 'roomofprey-sprite-audit-v2' || !Array.isArray(json.sprites)) {
    throw new Error('sprites: unexpected audit format');
  }
  const byName = new Map();
  for (const entry of json.sprites) {
    if (entry.status !== 'parsed-exact-eof' || !entry.parsed) {
      throw new Error(`sprites: ${entry.name} lacks an exact parse`);
    }
    if (byName.has(entry.name)) throw new Error(`sprites: duplicate ${entry.name}`);
    byName.set(entry.name, entry);
  }
  return byName;
}

export function sequenceCount(entry) {
  return entry.parsed.sequenceCount;
}

/** Native frame reset rule: negative or >= maxFrame becomes 0. */
export function resolveFrame(entry, seq, frame) {
  const sequences = entry.parsed.sequences;
  if (!Number.isInteger(seq) || seq < 0 || seq >= sequences.length) {
    throw new RangeError(`sprites: ${entry.name} has no sequence ${seq}`);
  }
  const maxFrame = sequences[seq].frameCount;
  if (!Number.isInteger(frame) || frame < 0 || frame >= maxFrame) return 0;
  return frame;
}

/** Directions are 1-based at runtime (valid values 1..4). */
export function directionParts(entry, seq, frame, direction1) {
  if (!Number.isInteger(direction1) || direction1 < 1 || direction1 > 4) {
    throw new RangeError(`sprites: direction must be 1..4, got ${direction1}`);
  }
  const resolved = resolveFrame(entry, seq, frame);
  const frameEntry = entry.parsed.sequences[seq].frames[resolved];
  if (!frameEntry) throw new RangeError(`sprites: ${entry.name} seq ${seq} has no frame ${resolved}`);
  return frameEntry.directions[direction1 - 1].parts;
}

/**
 * Explicit safe selection for presentation fallbacks (NOT native-proven
 * sequence selection): returns null when the sequence is empty instead of
 * crashing. Real cases: os/_SPR_ANI_99 seq 0 holds 0 frames, referenced by
 * maps 43/44/45/46/48/49.
 */
export function safeDirectionParts(entry, seq, frame, direction1) {
  const sequences = entry.parsed.sequences;
  if (!Number.isInteger(seq) || seq < 0 || seq >= sequences.length) return null;
  if (sequences[seq].frameCount === 0) return null;
  try {
    return directionParts(entry, seq, frame, direction1);
  } catch {
    return null;
  }
}
