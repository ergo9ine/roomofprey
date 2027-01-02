// @ts-check
/**
 * Retaining the 240x400 minigame surface (fb565 and Canvas2D paths).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { miniSurfaceFbOf } from '../../presentation/minigames/view.js';
import { native565RasterCanvas } from '../../presentation/render/native-presentation.js';
import { ROP1_MINI_SURFACE_W, ROP1_MINI_SURFACE_H } from './shared.js';
import { miniTimerPaintIsCurrent } from './timer-paint.js';

/**
 * Atomically retain the mini surface through the RGB565 framebuffer when
 * the live renderer owns one. Returns false when the caller must fall
 * back to the legacy Canvas2D copy.
 * @param {any} c
 * @param {any} source
 * @param {string} readMessage
 * @returns {boolean}
 */
function tryRetainMiniFb565(c, source, readMessage) {
  if (c.renderer?.fb?.kind !== 'rop1-fb565') return false;
  const sourceFb = miniSurfaceFbOf(source) ?? (source?.fb?.kind === 'rop1-fb565' ? source.fb : null);
  if (!sourceFb) return false;
  if (sourceFb.width !== ROP1_MINI_SURFACE_W || sourceFb.height !== ROP1_MINI_SURFACE_H) {
    throw new Error(readMessage);
  }
  c.renderer.invalidate?.();
  c.renderer.fb.copyFrom(sourceFb);
  c.renderer.present?.();
  return true;
}

/**
 * Copy the actual 240x400 mini surface into the room canvas. The caller has
 * already validated ownership and the source identity.
 * @param {any} c
 * @param {any} source
 * @param {string} sizeMessage
 * @param {string} readMessage
 * @returns {boolean}
 */
export function rop1RetainMiniSurface(c, source, sizeMessage, readMessage) {
  const canvas = c.state.dom.canvas;
  if (!source || source === canvas
    || source.width !== ROP1_MINI_SURFACE_W || source.height !== ROP1_MINI_SURFACE_H
    || canvas.width !== ROP1_MINI_SURFACE_W || canvas.height !== ROP1_MINI_SURFACE_H) {
    throw new Error(sizeMessage);
  }
  if (tryRetainMiniFb565(c, source, readMessage)) return true;
  const sourceContext = native565RasterCanvas(source).getContext('2d');
  const target = c.renderer?.ctx ?? canvas.getContext('2d');
  const pixels = sourceContext.getImageData(0, 0, ROP1_MINI_SURFACE_W, ROP1_MINI_SURFACE_H);
  if (pixels.width !== ROP1_MINI_SURFACE_W || pixels.height !== ROP1_MINI_SURFACE_H
    || pixels.data?.length !== ROP1_MINI_SURFACE_W * ROP1_MINI_SURFACE_H * 4) {
    throw new Error(readMessage);
  }
  // A previously awaited room render must not overwrite the retained mini.
  // putImageData preserves bytes without transforms, alpha, clip or scaling.
  c.renderer?.invalidate?.();
  target.putImageData(pixels, 0, 0);
  c.renderer?.present?.();
  return true;
}

/**
 * Preserve the actual 240x400 mini surface before restoreMini exposes the host.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
export function retainMiniTimerSurface(c, owner, receipt) {
  if (!owner.mounted || owner.presented === false || !miniTimerPaintIsCurrent(c, owner, receipt)) return false;
  return rop1RetainMiniSurface(
    c,
    receipt.canvas,
    '미니게임 타이머 종료 화면의 크기가 240×400이 아닙니다.',
    '미니게임 타이머 종료 화면을 읽지 못했습니다.',
  );
}
