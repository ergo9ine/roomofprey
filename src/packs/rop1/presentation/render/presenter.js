// @ts-check
/** Thin Pack-1 presenter: injects the Pack-1 display attach + nearest
 *  presenter into the platform `createFb565Presenter`. */
import { attachRop1Display } from '../../../../platform/classic/rop1-display.js';
import { rop1NearestPresenterFor } from '../../../../platform/classic/fb565-factory.js';
import { createFb565Presenter } from '../../../../platform/render565/presenter.js';

export { presentFbToCanvas } from '../../../../platform/render565/presenter.js';

/**
 * @param {any} canvas
 * @param {{ policy?: any, doc?: any, attachDisplay?: Function, createNearest?: Function, ownsNearest?: boolean }} [options]
 * @returns {any}
 */
export function createRop1FbPresenter(
  canvas,
  { policy = null, doc = null, attachDisplay = attachRop1Display, createNearest = rop1NearestPresenterFor, ownsNearest = true } = {},
) {
  return createFb565Presenter(canvas, { policy, doc, attachDisplay, createNearest, ownsNearest });
}
