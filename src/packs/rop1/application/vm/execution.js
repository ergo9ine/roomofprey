// @ts-check
/** GameSession execution methods extracted as session helpers (called with the session as this). */
import { lookupChoiceLabelOverlay } from '../../../../platform/contracts/patch-overlays.js';
import { NativeCursorInput, checkNativeCursorContact } from '../player-actions.js';
import { CAMERA_SMOOTH_STEP } from '../../../../platform/classic/opening.js';
import { getSwitchChar, setSwitchChar } from '../../../../platform/classic/state.js';
import { PLAYER_DEADZONE_X, PLAYER_DEADZONE_Y, PLAYER_CURSOR_MIN, PLAYER_CURSOR_MAX_MARGIN } from './constants.js';
import { toSigned8, toSigned16, OP33_SPRITE_HIDE_SITES, SHARED_OBJECT_RESOLVERS } from './shared.js';
import { applyCursorDelta, scriptedCursorDirection } from './cursor.js';
import { execOpDefault } from './exec-ops-c.js';
import { OP_HANDLERS } from './op-handlers.js';

/** @this {any} */
export function execute(/** @type {any} */ entry, /** @type {any} */ ins) {
  const operands = Array.from(ins.operands);
  const diag = { chunkId: entry.id, offset: ins.offset, opcode: ins.opcode };
  const handler = Number.isInteger(ins.opcode) ? OP_HANDLERS[ins.opcode] : undefined;
  if (handler) return handler(this, { entry, ins, operands, diag });
  return execOpDefault(this, { entry, ins, operands, diag });
}


// ---- Pack 1 extracted opcode helpers ----

/** @this {any} */
export function _execOp33ObjectShow(/** @type {any} */ entry, /** @type {any} */ ins, /** @type {any} */ operands) {
  const [rawKind, index, visible] = operands;
  const kind = this._op33SpriteKind(entry, ins, rawKind, index, visible);
  if (kind >= 1 && kind <= 6) {
    // Approved ROP1-B150 (S01-V01): skip out-of-range kind-6 zone show flag.
    if (!this.patchEnabled('ROP1-B150') || kind !== 6 || index < this.game.zones.length) {
      this.game.objShow[`${kind}:${index}`] = visible === 1;
    } else {
      this.firePatch('ROP1-B150', 'vm.execute.op33', { mapId: this.mapId, kind, index });
    }
    this.effects.push({ type: 'objectShow', mapId: this.mapId, kind, index, visible: visible === 1 });
  } else {
    this.effects.push({ type: 'objectShow', mapId: this.mapId, kind, index, ignored: true });
  }
  entry.pc += 1;
  return 1;
}

/** @this {any} */
export function _execSkipCoverArm(/** @type {any} */ entry, /** @type {any} */ opcode, /** @type {any} */ packed) {
  const isOut = packed > 99;
  const patchId = isOut ? 'ROP1-B346' : 'ROP1-B138';
  if (this.patchEnabled(patchId)) {
    this.game.covered = isOut;
    this.firePatch(patchId, `vm.execute.op${opcode}`, { mapId: this.mapId, packed }, true);
  }
  entry.pc += 1;
  return 1;
}

/** @this {any} */
export function _op33SpriteKind(/** @type {any} */ entry, /** @type {any} */ ins, /** @type {any} */ rawKind, /** @type {any} */ index, /** @type {any} */ visible) {
  const siteKey = `${this.mapId}:${entry.id}:${ins.offset}:${index}`;
  const isPack1SpriteHide = rawKind === 4 && visible === 0
    && this.patchEnabled('ROP1-B141')
    && OP33_SPRITE_HIDE_SITES.has(siteKey);
  const isPack1SpriteShow247 = rawKind === 4 && visible === 1
    && siteKey === '7:22:39:0' && this.patchEnabled('ROP1-B247');
  if (isPack1SpriteHide) this.firePatch('ROP1-B141', 'vm.execute.op33', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
  if (isPack1SpriteShow247) this.firePatch('ROP1-B247', 'vm.execute.op33', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
  return (isPack1SpriteHide || isPack1SpriteShow247) ? 5 : rawKind;
}

/** @this {any} */
export function _execOp44ScreenAlpha(/** @type {any} */ entry, /** @type {any} */ operands) {
  const [direction, r, g, b, tail = 0] = operands;
  this.skipping = false;
  this.screenColor = { r, g, b };
  const toScene = direction !== 0;
  const floor = toScene ? 0 : (Number.isInteger(tail) ? tail : 0);
  const currentAlpha = this._op44InitialAlpha(toScene, floor);
  // Approved ROP1-B324 (S04-V03): step toward op4 floor from below instead of snapping in 1 tick.
  const stepToward = this.patchEnabled('ROP1-B324') && !toScene && currentAlpha >= 0 && currentAlpha < floor;
  if (stepToward) this.firePatch('ROP1-B324', 'vm.execute.op44', { mapId: this.mapId, from: currentAlpha, floor }, true);
  this.game.screenAlpha = {
    direction, r, g, b, tail,
    alpha: currentAlpha,
    dx: stepToward ? 5 : (toScene ? 5 : -5),
    floor,
    ...(stepToward ? { stepToward: true } : {}),
    phase: 'fading',
  };
  this.alpha = currentAlpha;
  this.effects.push({ type: 'screenAlpha', mapId: this.mapId, direction, r, g, b, tail, alpha: currentAlpha, floor });
  entry.pc += 1;
  this.wait = 'fade44';
  return 0;
}

/** @this {any} */
export function _op44InitialAlpha(/** @type {any} */ toScene, /** @type {any} */ floor) {
  let currentAlpha = typeof this.alpha === 'number'
    && (this.alpha >= 0 || (this.gamePack.id === 1 && this.alpha === -1)) ? this.alpha : 255;
  if (toScene) {
    if (currentAlpha === 0) currentAlpha = 1;
    return currentAlpha;
  }
  // Approved ROP1-B251 (S09-01): start direction-0 fade from -1 sentinel at 254 when floor < 255.
  if (currentAlpha === -1 && this.patchEnabled('ROP1-B251') && floor < 255) {
    currentAlpha = 254;
    this.firePatch('ROP1-B251', 'vm.execute.op44', { mapId: this.mapId, floor }, true);
  }
  // Approved ROP1-B359 (S04-V01): keep 255 at floor 255 (no 1/255 tint blip).
  if (currentAlpha === 255 && (!this.patchEnabled('ROP1-B359') || floor < 255)) currentAlpha = 254;
  return currentAlpha;
}

// ---- Pack 1 character, object, cursor, camera, text & sprite helpers ----

/** @this {any} */
export function clearSameProfileRows(/** @type {any} */ row) {
  const data = this.characterData;
  if (data === null) return;
  let profile;
  try {
    profile = data.profileOfRow(row);
  } catch (error) {
    if (error instanceof RangeError) return;
    throw error;
  }
  if (profile === null || profile === undefined) return;
  for (let other = 0; other < 28; other++) {
    if (other === row || getSwitchChar(this.game, other) <= 0) continue;
    let otherProfile;
    try {
      otherProfile = data.profileOfRow(other);
    } catch (error) {
      if (error instanceof RangeError) continue;
      throw error;
    }
    if (otherProfile === profile) {
      setSwitchChar(this.game, other, 0);
      this.effects.push({ type: 'charReg', mapId: this.mapId, row: other, value: 0, updated: true, clearedByProfile: row });
    }
  }
}

/** @this {any} */
export function characterPopupTitle(/** @type {any} */ row) {
  const data = this.characterData;
  if (data === null) return null;
  try {
    const profile = data.profileOfRow(row);
    if (profile === null || profile === undefined) return null;
    return data.profileName(profile) ?? null;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** @this {any} */
export function resolveSharedObject(/** @type {any} */ kind, /** @type {any} */ index) {
  if (kind < 1 || kind > 6) return { x: 0, y: 0 };
  const override = this.game.objPos?.[`${kind}:${index}`];
  if (override !== undefined) return { x: override.x, y: override.y };
  const map = this.mapsById.get(this.mapId);
  const resolver = Number.isInteger(kind) ? SHARED_OBJECT_RESOLVERS[kind] : undefined;
  const obj = resolver ? resolver(this, map, index) : null;
  if (obj && Number.isFinite(obj.x) && Number.isFinite(obj.y)) return { x: obj.x, y: obj.y };
  return { x: 0, y: 0 };
}

/** @this {any} */
export function startFocusMove(/** @type {any} */ target) {
  if (this.gamePack.id === 1) this.cursorCameraTarget = null;
  this.cameraTarget = target;
  this.cameraKind = 'smooth';
  this.cameraEffOn = true;
  this.cameraPhase = null;
  this.effects.push({ type: 'cameraStart', mapId: this.mapId, kind: 'focus', target: { ...target } });
}

/** @this {any} */
export function clampCursorTarget(/** @type {any} */ x, /** @type {any} */ y) {
  const lo = PLAYER_CURSOR_MIN;
  const hiX = Math.max(lo, this.viewport.dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(lo, this.viewport.dims.h - PLAYER_CURSOR_MAX_MARGIN);
  return { tx: Math.max(lo, Math.min(hiX, x)), ty: Math.max(lo, Math.min(hiY, y)) };
}

/** @this {any} */
export function applyScriptedCursorDelta(/** @type {any} */ view, /** @type {any} */ dx, /** @type {any} */ dy, /** @type {any} */ axes = ['x', 'y']) {
  if (this.gamePack.id !== 1) return applyCursorDelta(this.game.cursor, this.camera, view, dx, dy);
  const cursor = { ...this.game.cursor };
  const b160 = this.patchEnabled('ROP1-B160');
  const b409 = this.patchEnabled('ROP1-B409');
  for (const axis of axes) {
    this._applyScriptedCursorAxis({ cursor, view, axis, delta: axis === 'x' ? dx : dy, b160, b409 });
  }
  return { cursor, camera: { ...this.camera } };
}

/** @this {any} */
export function _applyScriptedCursorAxis(/** @type {any} */ ctx) {
  const { cursor, view, axis, delta, b160, b409 } = ctx;
  const [size, deadzone, halfLcd] = axis === 'x'
    ? ['w', PLAYER_DEADZONE_X, 120] : ['h', PLAYER_DEADZONE_Y, 200];
  const candidate = cursor[axis] + delta;
  const camera = this.camera[axis];
  const maximum = view.maxscroll[axis];
  const direction = scriptedCursorDirection({
    delta, candidate, camera, maximum, displayedSize: view.displayed[size], deadzone,
  });
  if (direction) {
    this.cursorCameraTarget = {
      ...this.camera, [axis]: Math.max(0, Math.min(maximum, camera + direction * halfLcd)),
    };
  }
  // Approved ROP1-B160 (S05-01): clamp X candidate to PLAYER_CURSOR_MIN even when camX != 0.
  // Approved ROP1-B409 (S05-R1-01): clamp Y candidate to PLAYER_CURSOR_MIN even when camY != 0.
  const patchClamp = axis === 'x' ? b160 : b409;
  let lowClampedCandidate = candidate;
  if (candidate < PLAYER_CURSOR_MIN && (camera === 0 || patchClamp)) {
    lowClampedCandidate = PLAYER_CURSOR_MIN;
    if (axis === 'y' && camera !== 0) {
      this.firePatch('ROP1-B409', 'vm.applyScriptedCursorDelta', {
        mapId: this.mapId, axis, camera, before: candidate, after: PLAYER_CURSOR_MIN,
      });
    }
  }
  cursor[axis] = Math.min(view.dims[size] - PLAYER_CURSOR_MAX_MARGIN, lowClampedCandidate);
  this.refreshNativeCursorContact(cursor);
}

/** @this {any} @param {any} [cursor] @param {boolean} [checkEdge] */
export function refreshNativeCursorContact(cursor = undefined, checkEdge = true) {
  const activeCursor = cursor ?? this.game.cursor;
  if (this.gamePack.id !== 1 || this.viewport === null || this.mapId === null) return null;
  const policy = this.effectivePatchPolicy();
  this.nativeCursorInput ??= new NativeCursorInput(this.nativeDirectionKeys, policy);
  const snapshot = this.snapshot();
  snapshot.cursor = { ...snapshot.cursor, ...activeCursor };
  return checkNativeCursorContact(this.nativeCursorInput, snapshot,
    this.mapsById.get(this.mapId), this.nativeCursorSpriteDefs, { checkEdge, policy });
}

/** @this {any} */
export function progressCursorCamera() {
  const target = this.cursorCameraTarget;
  if (target === null) return;
  if (this.skipping) {
    this.camera = { ...target };
    this.cursorCameraTarget = null;
    return;
  }
  const dx = target.x - this.camera.x;
  const dy = target.y - this.camera.y;
  if (dx === 0 && dy === 0) { this.cursorCameraTarget = null; return; }
  const step = (/** @type {any} */ d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
  this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
}

/** Approved ROP1-B232 (S05-V04): drop scripted glide pan when cursor returns inside dead zone. */

/** @this {any} */
export function dropScriptedGestureCameraTarget() {
  if (!this.patchEnabled('ROP1-B232') || this.cursorCameraTarget === null || this.viewport === null) return;
  const target = this.cursorCameraTarget;
  const { displayed } = this.viewport;
  const screenX = this.game.cursor.x - this.camera.x;
  const screenY = this.game.cursor.y - this.camera.y;
  const armedX = target.x === this.camera.x ? null : target.x > this.camera.x;
  const armedY = target.y === this.camera.y ? null : target.y > this.camera.y;
  const stillOutX = armedX === null
    || (armedX ? screenX > displayed.w - PLAYER_DEADZONE_X : screenX < PLAYER_DEADZONE_X);
  const stillOutY = armedY === null
    || (armedY ? screenY > displayed.h - PLAYER_DEADZONE_Y : screenY < PLAYER_DEADZONE_Y);
  if (!stillOutX || !stillOutY) {
    this.cursorCameraTarget = null;
    this.firePatch('ROP1-B232', 'vm.dropScriptedGestureCameraTarget', { mapId: this.mapId });
  }
}

/** @this {any} */
export function moveCursorImmediate(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ kind) {
  const { tx, ty } = this.clampCursorTarget(x, y);
  const view = {
    dims: { ...this.viewport.dims },
    displayed: { ...this.viewport.displayed },
    maxscroll: { ...this.viewport.maxscroll },
  };
  const next = this.applyScriptedCursorDelta(
    view, tx - this.game.cursor.x, ty - this.game.cursor.y,
  );
  this.game.cursor = next.cursor;
  this.camera = next.camera;
  this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind, x: next.cursor.x, y: next.cursor.y });
}

/** @this {any} */
export function startCursorGlide(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ kind) {
  const { tx, ty } = this.clampCursorTarget(x, y);
  this.cursorGlide = { tx, ty };
  this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind, x: tx, y: ty });
}

/** @this {any} */
export function startCamera(/** @type {any} */ kind, /** @type {any} */ target, /** @type {any} */ operands) {
  if (this.gamePack.id === 1) this.cursorCameraTarget = null;
  this.cameraTarget = target;
  this.cameraKind = kind;
  this.cameraEffOn = true;
  this.cameraPhase = kind === 'direct' ? 'pending' : 'moving';
  this.effects.push({
    type: 'cameraStart', mapId: this.mapId, kind,
    worldCenter: { x: toSigned16(operands[0], operands[1]), y: toSigned16(operands[2], operands[3]) },
    target: { ...target },
  });
  this.wait = 'camera';
}

/** @this {any} */
export function startText(/** @type {any} */ opcode, /** @type {any} */ operands, /** @type {any} */ diag) {
  if (opcode === 35) {
    const [a, bRaw, textId] = operands;
    const motion = toSigned8(bRaw);
    const faceId = a % 10;
    const profileBase = (a % 100) <= 10 ? a % 10 : 10;
    const speaker = (a > 100 ? 100 : 0) + profileBase;
    const side = a > 99 ? 'right' : 'left';
    const rawText = this.mapString(textId, diag);
    this.dialogue = { rawText, profileId: speaker, mode: 0, side, textId, face: { a, faceId, motion, speaker } };
    this.effects.push({ type: 'portrait', mapId: this.mapId, a, faceId, motion, speaker, textId });
    return;
  }
  if (opcode === 36) {
    const [closeupId, textId] = operands;
    const rawText = this.mapString(textId, diag);
    this.dialogue = { rawText, profileId: null, mode: 0, side: 'none', textId, face: null, closeup: { id: closeupId, resource: `u/RPU${closeupId}` } };
    this.effects.push({ type: 'closeup', mapId: this.mapId, closeupId, textId, resource: `u/RPU${closeupId}` });
    return;
  }
  if (opcode === 37) {
    const [profileId, textId] = operands;
    const rawText = this.mapString(textId, diag);
    const side = profileId === 255 ? 'none' : (profileId <= 99 ? 'left' : 'right');
    this.dialogue = { rawText, profileId, mode: 0, side, textId, face: null };
    this.effects.push({ type: 'textbox', mapId: this.mapId, profileId, textId, mode: 0 });
    return;
  }
  if (opcode === 38) {
    const [textId] = operands;
    const rawText = this.mapString(textId, diag);
    this.dialogue = { rawText, profileId: null, mode: 3, side: 'none', textId, face: null };
    this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 3 });
    return;
  }
  if (opcode === 39) {
    const [textId] = operands;
    const rawText = this.mapString(textId, diag);
    this.dialogue = { rawText, profileId: null, mode: 1, side: 'none', textId, face: null };
    this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 1, fullscreen: true });
    return;
  }
  this.halt({ message: `Game: unsupported text opcode ${opcode}`, ...diag });
}

/** @this {any} */
export function blockOnSpriteMode(/** @type {any} */ mode, /** @type {any} */ _diag = undefined) {
  if (mode === 1) return 1;
  this.wait = 'animation';
  return 0;
}

/** @this {any} */
export function spriteFrameCount(/** @type {any} */ spriteId, /** @type {any} */ seq, /** @type {any} */ diag) {
  const sequences = this.spriteFrames.get(`s/RCES${spriteId}`);
  if (sequences === undefined) {
    this.halt({ message: `Game: unknown effect sprite s/RCES${spriteId} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
  }
  const frameCount = sequences[seq];
  if (!Number.isInteger(frameCount)) {
    this.halt({ message: `Game: effect sprite s/RCES${spriteId} has no sequence ${seq} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
  }
  return frameCount;
}

// Approved ROP1-B319 (S20-05): opcode 50/51 option labels served via script-overlay.js under PatchPolicy.
// Approved ROP1-B333 (S10-01): Pack 1 serves the standard spellings for the declared choice labels; strict-original and non-Pack-1 keep shipped text.

/** @this {any} */
export function servedChoiceLabel(/** @type {any} */ textId, /** @type {any} */ diag) {
  const rawText = this.mapString(textId, diag);
  return lookupChoiceLabelOverlay(rawText, {
    packId: this.gamePack?.id ?? 1,
    mapId: this.mapId,
    textId,
    policy: this.effectivePatchPolicy(),
  });
}

// ---- core composition delegates (src/platform/event-vm/vm-core.js) ----
