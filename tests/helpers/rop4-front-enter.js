/** Title -> game through the native front-end frames (src/ui/rop4/frontmount.js) for the in-process host stubs.
 *
 *  The front end is painted by the shipped frames; the shell only carries transparent mirror buttons over their collision
 *  zones (`data-rop4-control`). A mirror button's `click()` (keyboard activation) forwards a press + release at the zone centre,
 *  and the frames take input only in their idle states (logo / slide-in animations on the real clock), so each step taps
 *  until the next frame is up. */
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Tap the mirror button `label` until `done()` holds (the frames take input only in their idle states). */
export async function tapUntil(buttonByLabel, label, done, what = label, timeoutMs = 45000) {
  const started = Date.now();
  for (;;) {
    if (done()) return;
    if (Date.now() - started > timeoutMs) throw new Error(`front end: ${what} never happened`);
    const btn = buttonByLabel(label);
    if (btn) btn.click();
    await sleep(60);
  }
}

export async function enterGameThroughFront({ buttonByLabel, canvas, boot, shellEl, mode = 'new', slot = 1, timeoutMs = 60000 }) {
  const frame = () => shellEl()?._rop4Front?.frameName ?? null;
  const started = Date.now();
  for (;;) {
    if (canvas.dataset.rop4Phase === 'game' && boot()) return;
    if (Date.now() - started > timeoutMs) throw new Error(`front end: the game never started (frame ${frame()})`);
    // title (logo + 3 s splash on the real clock) -> touch -> MenuFrame row 0 -> GameStart -> NewLoad slot (a stored slot asks first:
    // NL_UseSlot @0xb9ad4 popup, confirm comp 9) -> GameFrame
    const label = { TitleFrame: '터치하여 시작', MenuFrame: '시작', GameStart: mode === 'new' ? '새 게임' : '이어하기' }[frame()]
      ?? (frame() === 'NewLoad' ? (buttonByLabel('확인') ? '확인' : `슬롯 ${slot}`) : null);
    const btn = label ? buttonByLabel(label) : null;
    if (btn) btn.click();
    await sleep(60);
  }
}
