const SHOWN_MS = 30000;
const ADVANCE_MS = 15000;
const POLL_MS = 50;
const PAGES = Object.freeze({
  mainmenu: 2, ingame: 2, collection: 1, episode: 1, mission: 2, costume: 1,
});

/**
 * Read the entry guide marker and the canvas centre point from #game.
 * @param {import('playwright-core').Page} page
 * @returns {Promise<{ x: number, y: number, top: string, marker: string } | null>}
 */
async function readGuide(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = rect.left + (640 * Math.floor(rect.width)) / 1280;
    const y = rect.top + (384 * Math.floor(rect.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null',
      marker: String(canvas.dataset.rop6EntryGuide || '') };
  });
}

/**
 * Parse a marker and reject any value outside the expected lane or page range.
 * @param {string} marker
 * @param {string} lane
 * @param {number} total
 * @returns {{ lane: string, page: number, state: string } | null}
 */
function parseMarker(marker, lane, total) {
  if (marker === '') return null;
  const match = /^([a-z]+):([1-9]\d*):(pending|entering|shown|closing)$/.exec(marker);
  if (!match) {
    throw new Error(`dismissEntryGuide got unexpected marker=${marker} for lane=${lane}`);
  }
  const parsed = { lane: match[1], page: Number(match[2]), state: match[3] };
  if (!Object.hasOwn(PAGES, parsed.lane) || parsed.lane !== lane
    || parsed.page > total) {
    throw new Error(`dismissEntryGuide got unexpected marker=${marker} for lane=${lane}`);
  }
  return parsed;
}

/**
 * Poll the marker until check accepts it or the timeout expires.
 * The check callback returns true when done and throws on a rejected marker.
 * @param {import('playwright-core').Page} page
 * @param {string} lane
 * @param {number} total
 * @param {number} timeoutMs
 * @param {string} wanted
 * @param {(parsed: object | null) => boolean} check
 * @returns {Promise<object>} the snapshot that satisfied check
 */
async function waitMarker(page, lane, total, timeoutMs, wanted, check) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const snap = await readGuide(page);
    if (!snap) {
      throw new Error(
        `dismissEntryGuide expected ${wanted} on #game, got no canvas (marker=-)`);
    }
    const parsed = parseMarker(snap.marker, lane, total);
    if (check(parsed)) return snap;
    if (Date.now() >= deadline) {
      throw new Error(
        `dismissEntryGuide timed out after ${timeoutMs}ms waiting for ${wanted} `
        + `(marker=${snap.marker || '-'})`);
    }
    await page.waitForTimeout(POLL_MS);
  }
}

/**
 * Resolve the auto pointer from the touch capability reported by the page.
 * @param {import('playwright-core').Page} page
 * @param {'auto'|'mouse'|'touch'} pointer
 * @returns {Promise<'mouse'|'touch'>}
 */
async function resolvePointer(page, pointer) {
  if (pointer !== 'auto') return pointer;
  const touch = await page.evaluate(() => (
    navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches
  ));
  return touch ? 'touch' : 'mouse';
}

/**
 * Dismiss every page of a first entry guide with real taps at the canvas centre.
 * An empty marker returns zero when required is false and no wait for appearance happens.
 * Call an optional dismissal only after the verified screen transition that arms the guide.
 * A required call waits for page 1 and then for every following page in order.
 * @param {import('playwright-core').Page} page
 * @param {'mainmenu'|'ingame'|'collection'|'episode'|'mission'|'costume'} lane
 * @param {{ required?: boolean, pointer?: 'auto'|'mouse'|'touch' }} [options]
 * @returns {Promise<number>} number of pages dismissed by this call
 */
export async function dismissEntryGuide(page, lane, { required = false, pointer = 'auto' } = {}) {
  if (!Object.hasOwn(PAGES, lane)) {
    throw new Error(
      `dismissEntryGuide expects lane ${Object.keys(PAGES).join(', ')}, `
      + `got lane=${lane || '-'}`);
  }
  if (pointer !== 'auto' && pointer !== 'mouse' && pointer !== 'touch') {
    throw new Error(
      `dismissEntryGuide expects pointer auto, mouse or touch, got pointer=${pointer || '-'}`);
  }
  const total = PAGES[lane];
  const firstSnap = await readGuide(page);
  if (!firstSnap) {
    throw new Error(
      `dismissEntryGuide expected #game for lane=${lane}, got no canvas (marker=-)`);
  }
  const first = parseMarker(firstSnap.marker, lane, total);
  if (!first && !required) return 0;
  if (first && first.page !== 1) {
    throw new Error(
      `dismissEntryGuide expected page 1 first for lane=${lane}, got marker=${firstSnap.marker}`);
  }
  let seenFirst = first !== null;
  let dismissed = 0;
  let input = pointer;
  for (let pageNo = 1; pageNo <= total; pageNo += 1) {
    await waitMarker(page, lane, total, SHOWN_MS, `shown ${lane} page ${pageNo}`, (parsed) => {
      if (!parsed) {
        if (pageNo === 1 && !seenFirst) return false;
        throw new Error(
          `dismissEntryGuide got premature disappearance before shown ${lane} page ${pageNo} (marker=-)`);
      }
      if (pageNo === 1) seenFirst = true;
      if (parsed.page !== pageNo) {
        throw new Error(
          `dismissEntryGuide expected shown page ${pageNo} for lane=${lane}, `
          + `got marker=${lane}:${parsed.page}:${parsed.state}`);
      }
      if (parsed.state === 'closing') {
        throw new Error(
          `dismissEntryGuide got closing before a tap on shown ${lane} page ${pageNo} `
          + `(marker=${lane}:${pageNo}:closing)`);
      }
      return parsed.state === 'shown';
    });
    const shown = await readGuide(page);
    const shownParsed = shown ? parseMarker(shown.marker, lane, total) : null;
    if (!shown || !shownParsed || shownParsed.page !== pageNo
        || shownParsed.state !== 'shown' || shown.top !== 'game') {
      throw new Error(
        `dismissEntryGuide expected shown ${lane} page ${pageNo} on canvas, `
        + `got marker=${shown?.marker || '-'} top=${shown?.top || '-'}`);
    }
    if (input === 'auto') input = await resolvePointer(page, input);
    if (input === 'touch') await page.touchscreen.tap(shown.x, shown.y);
    else await page.mouse.click(shown.x, shown.y);
    dismissed += 1;
    await waitMarker(page, lane, total, ADVANCE_MS, `advance after ${lane} page ${pageNo}`, (parsed) => {
      if (!parsed) {
        if (pageNo === total) return true;
        throw new Error(
          `dismissEntryGuide got premature disappearance after ${lane} page ${pageNo} (marker=-)`);
      }
      if (parsed.page === pageNo) {
        if (parsed.state === 'pending' || parsed.state === 'entering') {
          throw new Error(
            `dismissEntryGuide got unexpected state after a tap on ${lane} page ${pageNo} `
            + `(marker=${lane}:${pageNo}:${parsed.state})`);
        }
        return false;
      }
      if (parsed.page === pageNo + 1) {
        if (parsed.state === 'closing') {
          throw new Error(
            `dismissEntryGuide got closing before a tap on shown ${lane} page ${parsed.page} `
            + `(marker=${lane}:${parsed.page}:closing)`);
        }
        return true;
      }
      throw new Error(
        `dismissEntryGuide expected advance from ${lane} page ${pageNo}, `
        + `got marker=${lane}:${parsed.page}:${parsed.state}`);
    });
  }
  const done = await readGuide(page);
  if (!done) {
    throw new Error(
      `dismissEntryGuide expected cleared marker for lane=${lane}, got no canvas (marker=-)`);
  }
  parseMarker(done.marker, lane, total);
  if (done.marker !== '') {
    throw new Error(
      `dismissEntryGuide expected cleared marker after ${total} page(s) for lane=${lane}, got marker=${done.marker}`);
  }
  return dismissed;
}
