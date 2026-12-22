// Pack-4 front end (title / menu / game start / slot picker, src/ui/rop4/frontmount.js) for the headless scenarios.
//
// The front-end screens are the shipped native frames painted on the canvas; the shell only carries transparent mirror buttons over
// their collision zones. A frame takes input only in its idle states (logo, slide-in and close animations run on the real clock), so a
// scenario step "tap control L" is: wait for L, tap it, and repeat until L is gone (the frame moved on) - exactly what a player does
// when a tap during an animation is ignored. `tap` performs ONE tap of the (selector) control.
export const FRONT_FLOW_LABELS = new Set(['터치하여 시작', '시작', '새 게임', '이어하기', '슬롯 1', '슬롯 2', '슬롯 3', '확인']);

export async function tapFrontControl(page, label, tap, { timeoutMs = 60000 } = {}) {
  const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
  if (!FRONT_FLOW_LABELS.has(label)) { await tap(); return; }
  await page.waitForSelector(sel, { timeout: timeoutMs });
  const started = Date.now();
  for (;;) {
    try { await tap(); } catch { /* the zone moved between the wait and the tap: look again */ }
    await page.waitForTimeout(300);
    if (!(await page.$(sel))) return;
    if (Date.now() - started > timeoutMs) throw new Error(`front end: the "${label}" tap never moved the frame on`);
  }
}

async function waitForOp74Settle(page, before) {
  const until = Date.now() + 450;
  while (Date.now() < until) {
    await page.waitForTimeout(40);
    const cur = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const canvas = document.getElementById('game');
      const fx = [...(boot?.session?.effects ?? [])].reverse().find((e) => e?.type === 'dialogue');
      return {
        wait: boot?.session?.wait ?? null,
        op: fx?.opcode ?? null,
        event: canvas?.dataset?.rop4Event ?? null,
        caption: canvas?.dataset?.rop4Caption ?? null,
      };
    });
    if (cur.wait !== 'dialogue' || (cur.op !== 74 && cur.event !== 'dialogue:74') || cur.caption !== before.caption) {
      return;
    }
  }
}

/**
 * Answer the entry waits of a fresh game like a player and return once the room rests idle. The funnel PARKS the entry line (TickMovie BUSY
 * terminus @0x86dd0, released only by the box-tap OK @0x86d30), and the script behind it (audio ops, frame-clock waits) only continues after
 * the answer. The box tap is a press+release pair of DOM pointer events dispatched in the SAME turn as the live-wait check (a real mouse
 * click crosses the CDP boundary after the wait was read, and one that lands after the line went away is a stray WORLD tap).
 */
export async function drainEntryToIdle(page, { stableMs = 1200, timeoutMs = 90000, onTap = () => {} } = {}) {
  const live = () => page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot?.session?.wait ?? null);
  const deadline = Date.now() + timeoutMs;
  let idleSince = null;
  for (;;) {
    if (Date.now() > deadline) throw new Error(`entry drain: the waits never cleared (wait=${await live()})`);
    const wait = await live();
    if (wait === null || wait === undefined) {
      idleSince ??= Date.now();
      if (Date.now() - idleSince > stableMs) return;
      await page.waitForTimeout(100);
      continue;
    }
    idleSince = null;
    if (wait === 'dialogue') {
      const before = await page.evaluate(() => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        if (boot?.session?.wait !== 'dialogue') return null;
        const canvas = document.getElementById('game');
        const fx = [...(boot.session.effects ?? [])].reverse().find((e) => e?.type === 'dialogue');
        const op = fx?.opcode ?? null;
        const event = canvas.dataset.rop4Event ?? null;
        const caption = canvas.dataset.rop4Caption ?? null;
        const rect = canvas.getBoundingClientRect();
        const init = {
          clientX: rect.left + (200.5 * rect.width) / 400, clientY: rect.top + (120.5 * rect.height) / 240,
          pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true, cancelable: true,
        };
        canvas.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
        canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
        return { op, event, caption };
      });
      if (before) onTap();
      if (before && (before.op === 74 || before.event === 'dialogue:74')) {
        await waitForOp74Settle(page, before);
        continue;
      }
    }
    await page.waitForTimeout(60);
  }
}

/**
 * Answer the entry lines of a fresh game one box tap at a time (same guarded press+release as drainEntryToIdle) until `done(dataset)` holds,
 * then stop tapping and leave the park where the predicate caught it: the entry's audio ops sit BEHIND its lines, so a lane that proves what
 * the entry played reads the dataset while the line that follows the effect is still parked (a further tap would add the next ops).
 */
export async function answerEntryUntil(page, done, { timeoutMs = 90000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const ds = await page.evaluate(() => ({ ...document.getElementById('game').dataset }));
    if (done(ds)) return ds;
    if (Date.now() > deadline) throw new Error(`entry answer: the awaited state never came (dataset ${JSON.stringify(ds).slice(0, 400)})`);
    await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      if (boot?.session?.wait !== 'dialogue') return;
      const canvas = document.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      const init = {
        clientX: rect.left + (200.5 * rect.width) / 400, clientY: rect.top + (120.5 * rect.height) / 240,
        pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true, cancelable: true,
      };
      canvas.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
    });
    await page.waitForTimeout(250);
  }
}
