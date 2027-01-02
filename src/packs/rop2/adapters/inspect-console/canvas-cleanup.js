// @ts-check
/**
 * Pack-2 host inspect console — Canvas dataset/style/children artifact cleanup leaf.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

/**
 * @param {any} canvas
 * @returns {void}
 */
export function resetRop2CanvasArtifacts(canvas) {
  if (!canvas) return;
  clearRop2CanvasDataset(canvas);
  if (typeof canvas.removeAttribute === 'function') canvas.removeAttribute('style');
  resetRop2CanvasStyle(canvas);
  replaceRop2CanvasChildren(canvas);
}

/**
 * @param {any} canvas
 * @returns {void}
 */
export function clearRop2CanvasDataset(canvas) {
  if (!canvas.dataset) return;
  delete canvas.dataset.game;
  for (const key of Object.keys(canvas.dataset)) {
    if (key.startsWith('rop2')) delete canvas.dataset[key];
  }
}

/**
 * @param {any} canvas
 * @returns {void}
 */
export function resetRop2CanvasStyle(canvas) {
  if (!canvas.style || typeof canvas.style !== 'object') return;
  canvas.style.width = '';
  canvas.style.height = '';
  if ('cssText' in canvas.style) canvas.style.cssText = '';
}

/**
 * @param {any} canvas
 * @returns {void}
 */
export function replaceRop2CanvasChildren(canvas) {
  if (typeof canvas.replaceChildren === 'function') {
    canvas.replaceChildren();
    return;
  }
  if (!('firstChild' in canvas) || typeof canvas.removeChild !== 'function') return;
  while (canvas.firstChild) canvas.removeChild(canvas.firstChild);
}

/**
 * @param {any} canvas
 * @returns {void}
 */
export function cleanupRop2DomArtifacts(canvas) {
  resetRop2CanvasArtifacts(canvas);
  if (typeof document === 'undefined') return;
  const panel = typeof document.getElementById === 'function' ? document.getElementById('rop2-notebook-panel') : null;
  if (panel && typeof panel.remove === 'function') panel.remove();
  const controls = typeof document.querySelector === 'function' ? document.querySelector('.controls') : null;
  if (!controls || typeof controls.querySelectorAll !== 'function') return;
  for (const el of controls.querySelectorAll('[data-rop2-control], [data-rop2-field]')) {
    const wrap = typeof el.closest === 'function' ? el.closest('label') : null;
    if (wrap && wrap !== controls && typeof wrap.remove === 'function') wrap.remove();
    else if (typeof el.remove === 'function') el.remove();
  }
}
