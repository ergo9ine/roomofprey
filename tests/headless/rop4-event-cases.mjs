/** RoP4 native event frame (dialogue + choice boxes) browser-live: the EventMgr UI half on the frame host
 *  (src/ui/rop4/eventmgr.js via src/ui/rop4/eventpresenter.js) owns the box once the VM parks a ported text op /
 *  a choice; real pointer gestures drive it like the device (latched touch, key release acts).
 *
 *  Run: QA_HEADLESS_CASES=tests/headless/rop4-event-cases.mjs node scripts/qa-headless.mjs --game 4 --filter rop4-event
 */
import assert from 'node:assert/strict';
import { tapFrontControl } from './rop4-front.mjs';

import { checkpointShot, poll } from './helpers.mjs';

const oracle = (page) => page.evaluate(() => {
  const canvas = document.getElementById('game');
  const d = canvas ? canvas.dataset : {};
  const boot = document.getElementById('rop4-shell')?._rop4Boot;
  return {
    game: d.game ?? null, state: d.rop4State ?? null, phase: d.rop4Phase ?? null, scene: d.rop4Scene ?? null,
    wait: boot?.session?.wait ?? null, event: d.rop4Event ?? null, tap: d.rop4Tap ?? null, err: d.rop4TapError ?? null,
    sceneErr: d.rop4SceneError ?? null,
    fx: (() => { const e = [...(boot?.session?.effects ?? [])].reverse().find((x) => x?.type === 'dialogue'); return e ? [e.opcode, [...(e.operands ?? [])], e.mode] : null; })(), status: document.getElementById('status')?.textContent ?? null,
    shell: Boolean(document.getElementById('rop4-shell') && !document.getElementById('rop4-shell').hidden),
  };
});

async function control(ctx, label) {
  await tapFrontControl(ctx.page, label, () => ctx.page.click(`#rop4-shell >> button[data-rop4-control="${label}"]`, { timeout: 3000 }));
}

async function bootToFirstPark(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  await poll(page, async () => {
    const st = await oracle(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 4 boot failed: ${st.status}`);
    return st.game === '4' && st.state === 'title' && st.shell ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 title' });
  for (const label of ['터치하여 시작', '시작', '새 게임', '슬롯 1']) await control(ctx, label);
  return poll(page, async () => {
    const st = await oracle(page);
    if (st.sceneErr) throw new Error(`scene boot failed: ${st.sceneErr}`);
    return st.phase === 'game' && st.wait === 'dialogue' && st.event ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 first parked dialogue owned by the event frame' });
}

async function tap(ctx, lx, ly) {
  const pt = await ctx.page.evaluate(([x, y]) => {
    const rect = document.getElementById('game').getBoundingClientRect();
    return { px: rect.left + ((x + 0.5) * rect.width) / 400, py: rect.top + ((y + 0.5) * rect.height) / 240 };
  }, [lx, ly]);
  await ctx.page.mouse.click(pt.px, pt.py);
}

export const rop4EventCases = [{
  id: 'rop4-event-dialogue-native',
  title: 'Game pack 4 native dialogue frame: the first parked line is the EventMgr TALK page (panel, typewriter, taps latch)',
  layer: 'browser-live',
  tags: ['dialogue', 'rop4', 'game4', 'event-frame'],
  run: async (ctx) => {
    const { page } = ctx;
    const first = await bootToFirstPark(ctx);
    assert.match(first.event, /^dialogue:\d+$/, 'the event frame owns the parked line');
    await checkpointShot(ctx, 'rop4-event-dialogue-0');
    const sample = () => page.evaluate(() => {
      const c = document.getElementById('game');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let panel = 0; let bright = 0;
      for (let y = 190; y < 240; y += 1) for (let x = 0; x < 360; x += 1) { const i = (y * c.width + x) * 4; panel += d[i] + d[i + 1] + d[i + 2] < 60 ? 1 : 0; bright += d[i] + d[i + 1] + d[i + 2] > 300 ? 1 : 0; }
      return { panel, bright, chain: [380, 385].map((x) => { const i = (100 * c.width + x) * 4; return d[i] + d[i + 1] + d[i + 2]; }) };
    });
    const s0 = await sample();
    assert.ok(s0.panel > 2000, `the TALK panel is dark under the text (${s0.panel})`);
    // taps: the first completes the page (or turns it), the loop ends when the room is idle again
    let steps = 0;
    for (; steps < 60; steps += 1) {
      const st = await oracle(page);
      if (st.wait !== 'dialogue') break;
      await tap(ctx, 200, 120);
      await page.waitForTimeout(120);
    }
    const end = await oracle(page);
    assert.notEqual(end.wait, 'dialogue', `the dialogue released after ${steps} taps (wait=${end.wait} err=${end.err})`);
    ctx.record({ rop4EventDialogue: { steps, end } });
    return { steps, wait: end.wait };
  },
}];

export const cases = rop4EventCases;
