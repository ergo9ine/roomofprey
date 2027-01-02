// @ts-check
/**
 * Pack-2 host minigame lane — Minigame sprite-record parsing, art/image-bank loading and the mount owner.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { SLOT_ART as ROP2_MG_SLOT_ART } from '../../application/minigames/index.js';
import { parseSpriteRecord } from '../../presentation/render/sprite.js';
import { drainRop2MiniQueuedInputs } from './mini-input.js';
import {
  readRop2MiniPolicy,
  finishRop2MiniMount,
  beginRop2MiniMount,
  installRop2MiniRecord,
} from './mini-state.js';

/**
 * @param {any} rawRec
 * @param {any} c
 * @returns {any}
 */
export function parseRop2MiniSpriteRecord(rawRec, c) {
  return parseSpriteRecord(Uint8Array.from(rawRec.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), rawRec.name, { policy: readRop2MiniPolicy(c) });
}

/**
 * @param {number} slot
 * @param {any} pending
 * @returns {{ recordNames: Set<string>, extras: any }}
 */
export function collectRop2MiniRecordNames(slot, pending) {
  const recordNames = new Set();
  if (ROP2_MG_SLOT_ART[slot]?.bg) recordNames.add(ROP2_MG_SLOT_ART[slot].bg);
  if (pending.bgRecord) recordNames.add(pending.bgRecord);
  const extras = ROP2_MG_SLOT_ART[slot]?.extras ?? {};
  for (const name of [extras.timerStrip, extras.gbm, extras.spriteAtlas]) if (name) recordNames.add(name);
  // [p2-F5] F3 HUNK A art: i/IMG_SPACE rides the bundle so the drawUI softkey
  // pair (GameFrame_drawUI @ 0x42be8/@ 0x42c14) paints; the painter skipped the
  // icons silently while the bank was absent (MiniGame_Render never fails the
  // frame without them — host-owned art, @ 0x44ce8).
  recordNames.add('i/IMG_SPACE');
  // MiniGame_DrawPopUp → EventMgr_drawDnArrow @ 0x39ec4 blits _cGUIImage children.
  recordNames.add('i/IMG_GUI');
  // GameFrame_drawTimer(1) @ 0x45108 via MiniGame_Render @ 0x6879c..0x687a8
  // paints the active chapter countdown over the minigame with i/IMG_TIMER.
  recordNames.add('i/IMG_TIMER');
  if (pending.imbRecord) recordNames.add(pending.imbRecord);
  if (pending.roomBackRecord) recordNames.add(pending.roomBackRecord);
  return { recordNames, extras };
}

/**
 * @param {any} c
 * @param {Set<string>} recordNames
 * @returns {Promise<any>}
 */
export async function loadRop2MiniImageBanks(c, recordNames) {
  const manifest = c.rop2.pack2.manifest;
  const images = /** @type {any} */ ({});
  for (const name of recordNames) {
    if (name === 'i/IMG_TIMER' && c.state.art.timerArt) {
      images[name] = [c.state.art.timerArt];
      continue;
    }
    const record = manifest.recordByName.get(name);
    if (!record) throw new Error(`rop2 minigame art: missing manifest record ${name}`);
    const list = [];
    for (const id of record.imageIds ?? []) {
      const image = manifest.imageById.get(id);
      list.push(image ? await c.renderer.loadImage(image.src, image.format) : null);
    }
    images[name] = list;
    if (name === 'i/IMG_TIMER' && list[0] && !c.state.art.timerArt) c.state.art.timerArt = list[0];
  }
  return images;
}

/**
 * @param {any} c
 * @param {number} slot
 * @param {any} pending
 * @returns {Promise<any>}
 */
export async function ensureRop2MiniArt(c, slot, pending) {
  await Promise.resolve(c.ensureRop2HostArt?.()).catch(() => null); // font (may stay null; the painter degrades to canvas text)
  const { recordNames, extras } = collectRop2MiniRecordNames(slot, pending);
  const images = await loadRop2MiniImageBanks(c, recordNames);
  const sprites = /** @type {any} */ ({});
  const spriteImages = /** @type {any} */ ({});
  if (extras.sprite && images[extras.spriteAtlas]) {
    const raw = (c.rop2.pack2.sprites?.raw?.sprites ?? []).find(/** @param {any} item */ (item) => item.name === extras.sprite && item.payloadHex);
    if (!raw) throw new Error(`rop2 minigame art: missing sprite payload ${extras.sprite}`);
    sprites[extras.sprite] = parseRop2MiniSpriteRecord(raw, c);
    spriteImages[extras.spriteAtlas] = images[extras.spriteAtlas];
  }
  return {
    images, banks: images, sprites, spriteImages,
    texts: c.rop2.content?.textBanks?.['t/T_MINI'] ? { 't/T_MINI': true } : {},
    font: c.state.art.hostArt?.font ?? null,
  };
}

/**
 * MiniGame_LoadRes @ 0x68810 loads all family resources before
 * MiniGame_Initialize (@ 0x689b8) and LoadFrame_Finalize (@ 0x5b6b8). The host
 * gates input dispatch, minigame frames and clocks until art is ready.
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function mountRop2Minigame(c) {
  if (c.state.mini.active || c.state.mini.mounting) return;
  const pending = c.rop2.session.pendingRequest;
  if (!pending || pending.type !== 'minigame') return;
  const mount = beginRop2MiniMount(c, pending);
  if (!mount) return;
  c.rop2PublishWaitState({ error: null, wait: 'minigame' });
  try {
    const art = await ensureRop2MiniArt(c, mount.slot, pending);
    if (c.rop2.session.pendingRequest !== pending) return;
    installRop2MiniRecord(c, pending, mount.slot, mount.state, mount.createCtx, art);
    drainRop2MiniQueuedInputs(c, mount.state);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MiniError = String(error?.message ?? error);
  } finally {
    finishRop2MiniMount(c);
  }
}
