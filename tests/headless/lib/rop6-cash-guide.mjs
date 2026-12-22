const SHOWN_MS = 30000;
const CLEARED_MS = 15000;
/**
 * Read CashShop state and the slot 0 client point from #game.
 * @param {import('playwright-core').Page} page
 * @returns {Promise<{ x: number, y: number, top: string, screen: string, marker: string, bought: string } | null>}
 */
async function readGuide(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = rect.left + (190 * Math.floor(rect.width)) / 1280;
    const y = rect.top + (300 * Math.floor(rect.height)) / 768;
    const el = document.elementFromPoint(x, y);
    const ds = canvas.dataset;
    return { x, y, top: el ? (el.id || el.tagName) : 'null',
      screen: String(ds.rop6MainmenuScreen || ''), marker: String(ds.rop6CashHelp || ''),
      bought: String(ds.rop6ShopBought || '') };
  });
}
/**
 * Wait for the mounted CashShop help marker to reach wanted.
 * @param {import('playwright-core').Page} page
 * @param {string} wanted
 * @param {number} timeoutMs
 * @returns {Promise<void>}
 */
async function waitMarker(page, wanted, timeoutMs) {
  try {
    await page.waitForFunction((want) => {
      const ds = document.getElementById('game')?.dataset;
      return String(ds?.rop6MainmenuScreen || '').startsWith('cashshop:')
        && String(ds?.rop6CashHelp || '') === want;
    }, wanted, { polling: 'raf', timeout: timeoutMs });
  } catch (error) {
    const now = await readGuide(page).catch(() => null);
    throw new Error(
      `dismissFirstCashHelp timed out after ${timeoutMs}ms waiting for '${wanted}' `
      + `(screen=${now?.screen || '-'} marker=${now?.marker || '-'})`, { cause: error });
  }
}
/**
 * Dismiss the first CashShop help with one real tap over product slot 0.
 * @param {import('playwright-core').Page} page
 * @param {'mouse'|'touch'} [input]
 * @param {{ required?: boolean }} [options]
 * @returns {Promise<boolean>} true when this call dismissed the help
 */
export async function dismissFirstCashHelp(page, input = 'mouse', { required = false } = {}) {
  const first = await readGuide(page);
  if (!first?.screen.startsWith('cashshop:')) {
    throw new Error(
      `dismissFirstCashHelp expects a mounted cashshop, got screen=${first?.screen || '-'} marker=${first?.marker || '-'}`);
  }
  if (first.marker === '' && !required) return false;
  await waitMarker(page, 'shown', SHOWN_MS);
  const shown = await readGuide(page);
  if (!shown?.screen.startsWith('cashshop:') || shown.marker !== 'shown' || shown.top !== 'game') {
    throw new Error(
      `dismissFirstCashHelp expected shown help on canvas, got screen=${shown?.screen || '-'} `
      + `marker=${shown?.marker || '-'} top=${shown?.top || '-'}`);
  }
  if (input === 'touch') await page.touchscreen.tap(shown.x, shown.y);
  else await page.mouse.click(shown.x, shown.y);
  await waitMarker(page, '', CLEARED_MS);
  const done = await readGuide(page);
  if (!done?.screen.startsWith('cashshop:') || done.bought !== shown.bought) {
    throw new Error(
      `dismissFirstCashHelp expected mounted CashShop and unchanged purchases, got screen=${done?.screen || '-'} `
      + `before=${shown.bought || '-'} after=${done?.bought || '-'}`);
  }
  return true;
}
