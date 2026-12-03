/**
 * RoP4 (game pack 4) production-mode (`?game=4` without `?inspect=1`) & PG-01
 * restart pointer-dedup smoke/regression lane.
 *
 * Load with:
 *   QA_HEADLESS_CASES=tests/headless/rop4-prod-cases.mjs node scripts/qa-headless.mjs --game 4
 */
import assert from 'node:assert/strict';
import { checkpointShot, poll } from './helpers.mjs';
import { drainEntryToIdle } from './rop4-front.mjs';

const FLOW_LABELS = new Set(['터치하여 시작', '시작', '새 게임', '슬롯 1']);

async function shellState(page) {
  return page.evaluate(() => {
    const html = document.documentElement;
    const canvas = document.getElementById('game');
    const shell = document.getElementById('rop4-shell');
    const boot = shell?._rop4Boot ?? null;
    const d = canvas ? canvas.dataset : {};
    const cStyle = shell ? getComputedStyle(shell) : null;
    const rect = canvas ? canvas.getBoundingClientRect() : null;
    return {
      inspect: html.getAttribute('data-inspect'),
      pack: html.getAttribute('data-pack'),
      game: d.game ?? null,
      state: d.rop4State ?? null,
      phase: d.rop4Phase ?? null,
      scene: d.rop4Scene ?? null,
      wait: boot?.session?.wait ?? null,
      sysMenu: d.rop4SystemMenu ?? null,
      quitVia: d.rop4QuitToTitle ?? null,
      hudRects: d.rop4HudRects ?? null,
      sceneErr: d.rop4SceneError ?? null,
      tapErr: d.rop4TapError ?? null,
      shellDisplay: cStyle ? cStyle.display : null,
      canvasW: canvas ? canvas.width : null,
      canvasH: canvas ? canvas.height : null,
      rect: rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null,
      controls: shell
        ? [...shell.querySelectorAll('button[data-rop4-control]')].map((b) => b.getAttribute('data-rop4-control'))
        : [],
    };
  });
}

async function canvasPointForControl(page, label) {
  return page.evaluate((lbl) => {
    const canvas = document.getElementById('game');
    const shell = document.getElementById('rop4-shell');
    const btn = shell?.querySelector(`button[data-rop4-control="${lbl}"]`);
    if (!canvas || !btn) return null;
    const clientX = parseFloat(btn.style.left) + parseFloat(btn.style.width) * 0.5;
    const clientY = parseFloat(btn.style.top) + parseFloat(btn.style.height) * 0.5;
    const hit = document.elementFromPoint(clientX, clientY);
    return {
      clientX,
      clientY,
      hitCanvas: hit === canvas,
      hitTag: hit ? `${hit.tagName}${hit.id ? `#${hit.id}` : ''}` : null,
    };
  }, label);
}

async function canvasClientForLogical(page, lx, ly) {
  return page.evaluate(([x, y]) => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const lw = Number(canvas.width) || 400;
    const lh = Number(canvas.height) || 240;
    const scale = Math.min(rect.width / lw, rect.height / lh);
    const marginX = (rect.width - lw * scale) * 0.5;
    const marginY = (rect.height - lh * scale) * 0.5;
    return {
      x: rect.left + marginX + (x + 0.5) * scale,
      y: rect.top + marginY + (y + 0.5) * scale,
    };
  }, [lx, ly]);
}

async function clickControlViaCanvas(ctx, label) {
  const { page } = ctx;
  await poll(page, async () => {
    const st = await shellState(page);
    return st.controls.includes(label)
      ? { ok: true, value: st }
      : { ok: false, detail: `waiting control ${label} (have ${JSON.stringify(st.controls)})` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: `wait control ${label}` });
  const deadline = Date.now() + 45000;
  for (;;) {
    const pt = await canvasPointForControl(page, label);
    if (!pt) return;
    assert.equal(pt.hitCanvas, true, `${label}: production canvas hit-test lands on CANVAS#game (got ${pt.hitTag})`);
    await page.mouse.click(pt.clientX, pt.clientY);
    await page.waitForTimeout(300);
    const st = await shellState(page);
    if (!FLOW_LABELS.has(label) || !st.controls.includes(label)) return;
    if (Date.now() > deadline) throw new Error(`canvas click on "${label}" did not advance frame`);
  }
}

async function bootProdNewGameViaCanvas(ctx) {
  for (const label of ['터치하여 시작', '시작', '새 게임', '슬롯 1']) {
    await clickControlViaCanvas(ctx, label);
  }
  const entered = await poll(ctx.page, async () => {
    const st = await shellState(ctx.page);
    if (st.sceneErr) throw new Error(`scene boot failed: ${st.sceneErr}`);
    return st.phase === 'game' && st.scene !== null
      ? { ok: true, value: st }
      : { ok: false, detail: `phase=${st.phase} scene=${st.scene}` };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 enters game scene without inspect=1' });
  await drainEntryToIdle(ctx.page, { onTap: () => ctx.record({ prodTap: 'dialogue-ok' }) });
  return entered;
}

async function measureHorizontalDragDelta(page) {
  const before = await page.evaluate(() => {
    const c = document.getElementById('rop4-shell')?._rop4Boot?.session?.cursorSession4;
    return c ? { x: c.blk[0x0c] | (c.blk[0x0d] << 8), y: c.blk[0x0e] | (c.blk[0x0f] << 8) } : null;
  });
  assert.ok(before, 'cursorSession4 present before room drag');
  const p0 = await canvasClientForLogical(page, 200, 120);
  const p1 = await canvasClientForLogical(page, 160, 120);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  await page.mouse.move(p1.x, p1.y, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  const after = await page.evaluate(() => {
    const d = document.getElementById('game')?.dataset;
    const c = document.getElementById('rop4-shell')?._rop4Boot?.session?.cursorSession4;
    return {
      tapErr: d?.rop4TapError ?? null,
      x: c ? (c.blk[0x0c] | (c.blk[0x0d] << 8)) : null,
      y: c ? (c.blk[0x0e] | (c.blk[0x0f] << 8)) : null,
    };
  });
  assert.equal(after.tapErr, null, `room drag caused tapErr=${after.tapErr}`);
  return { dx: after.x - before.x, dy: after.y - before.y };
}

const rop4ProdShellH4Smoke = {
  id: 'rop4-prod-shell-h4-smoke',
  title: 'Pack 4 production ?game=4 (no inspect=1): [p6-PP] H4 hides #rop4-shell while New Game plays directly via canvas',
  layer: 'browser-live',
  tags: ['rop4', 'game4', 'smoke', 'production'],
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=4`, { waitUntil: 'domcontentloaded' });
    const ready = await poll(page, async () => {
      const st = await shellState(page);
      return st.game === '4' && st.state === 'title' && st.controls.includes('터치하여 시작')
        ? { ok: true, value: st }
        : { ok: false, detail: JSON.stringify(st) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'prod ?game=4 title ready' });
    assert.equal(ready.inspect, '0', 'data-inspect stays 0 without ?inspect=1');
    assert.equal(ready.pack, '4', 'data-pack stamps 4');
    assert.equal(ready.shellDisplay, 'none', '[p6-PP] H4: #rop4-shell is display:none in normal play');
    assert.ok(ready.rect && ready.rect.width > 100 && ready.rect.height > 60, 'canvas#game visible with live geometry');

    await bootProdNewGameViaCanvas(ctx);
    const inGame = await shellState(page);
    assert.equal(inGame.phase, 'game');
    assert.equal(inGame.scene, '163');
    assert.equal(inGame.shellDisplay, 'none', '[p6-PP] H4 holds in-game without inspect=1');
    const lit = await page.evaluate(() => {
      const c = document.getElementById('game');
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] + data[i + 1] + data[i + 2] > 30) count += 1;
      }
      return count;
    });
    assert.ok(lit > 200, `canvas painted live game scene without inspect=1 (${lit})`);
    await checkpointShot(ctx, 'rop4-prod-h4-ingame');
    return { scene: inGame.scene, shellDisplay: inGame.shellDisplay, lit };
  },
};

const rop4ProdRestartPointerDedup = {
  id: 'rop4-prod-restart-pointer-dedup',
  title: 'Pack 4 PG-01: QuitToTitle restart does not stack duplicate canvas pointer listeners or drag multipliers',
  layer: 'browser-live',
  tags: ['rop4', 'game4', 'regression', 'pointer'],
  run: async (ctx) => {
    const { page } = ctx;
    await page.addInitScript(() => {
      const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
      const active = Object.fromEntries(types.map((t) => [t, new Set()]));
      window.__rop4CanvasActivePtrCounts = () => Object.fromEntries(types.map((t) => [t, active[t].size]));
      const origAdd = HTMLCanvasElement.prototype.addEventListener;
      const origRemove = HTMLCanvasElement.prototype.removeEventListener;
      HTMLCanvasElement.prototype.addEventListener = function addTracked(type, fn, opts) {
        if (this?.id === 'game' && Object.hasOwn(active, type) && fn) active[type].add(fn);
        return origAdd.call(this, type, fn, opts);
      };
      HTMLCanvasElement.prototype.removeEventListener = function removeTracked(type, fn, opts) {
        if (this?.id === 'game' && Object.hasOwn(active, type) && fn) active[type].delete(fn);
        return origRemove.call(this, type, fn, opts);
      };
    });
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=4`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const st = await shellState(page);
      return st.game === '4' && st.state === 'title' ? { ok: true, value: st } : { ok: false, detail: st.state };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'pg01 title ready' });

    await bootProdNewGameViaCanvas(ctx);
    const countsBefore = await page.evaluate(() => window.__rop4CanvasActivePtrCounts());
    assert.deepEqual(
      countsBefore,
      { pointerdown: 1, pointermove: 1, pointerup: 1, pointercancel: 1 },
      'exactly 1 active set of canvas pointer listeners on first funnel',
    );
    const drag1 = await measureHorizontalDragDelta(page);
    assert.ok(drag1.dx < 0 && drag1.dx >= -45, `first game 1x horizontal drag delta=${drag1.dx}`);

    // Open in-game HUD system menu (comp 12) and click Title row twice -> QuitToTitle
    const bar = await poll(page, async () => {
      const st = await shellState(page);
      const r = st.hudRects ? JSON.parse(st.hudRects) : null;
      return r?.state === 3 && r.buttons?.[12] ? { ok: true, value: r } : { ok: false, detail: st.hudRects };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'pg01 state-3 hud rects' });
    const mPt = await canvasClientForLogical(
      page,
      Math.round(bar.buttons[12].x + bar.buttons[12].w / 2),
      Math.round(bar.buttons[12].y + bar.buttons[12].h / 2),
    );
    await page.mouse.click(mPt.x, mPt.y);

    const rows = await poll(page, async () => {
      const a = await shellState(page);
      const ra = a.hudRects ? JSON.parse(a.hudRects) : null;
      if (a.sysMenu !== 'open' || ra?.state !== 4 || !ra.rows?.[3]) return { ok: false, detail: a.hudRects };
      await page.waitForTimeout(150);
      const b = await shellState(page);
      const rb = b.hudRects ? JSON.parse(b.hudRects) : null;
      return JSON.stringify(ra.rows) === JSON.stringify(rb?.rows)
        ? { ok: true, value: rb.rows }
        : { ok: false, detail: 'system menu sliding' };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'pg01 system menu settled' });

    const titlePt = await canvasClientForLogical(
      page,
      Math.round(rows[3].x + rows[3].w / 2),
      Math.round(rows[3].y + rows[3].h / 2),
    );
    await page.mouse.click(titlePt.x, titlePt.y);
    await page.waitForTimeout(120);
    await page.mouse.click(titlePt.x, titlePt.y);

    await poll(page, async () => {
      const st = await shellState(page);
      return st.phase === 'menu' && st.quitVia
        ? { ok: true, value: st }
        : { ok: false, detail: `phase=${st.phase} quitVia=${st.quitVia}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'pg01 returned to main menu' });

    // Restart New Game #2 via Menu -> GameStart -> NewLoad -> Slot 1
    for (const label of ['시작', '새 게임', '슬롯 1']) await clickControlViaCanvas(ctx, label);
    await poll(page, async () => {
      const st = await shellState(page);
      return st.phase === 'game' && st.scene !== null ? { ok: true, value: st } : { ok: false, detail: st.phase };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'pg01 restarted into scene' });
    await drainEntryToIdle(page, { onTap: () => ctx.record({ prodTap: 'dialogue-ok-2' }) });

    const countsAfter = await page.evaluate(() => window.__rop4CanvasActivePtrCounts());
    assert.deepEqual(countsAfter, countsBefore, 'PG-01: restart does not add duplicate canvas pointer listeners');
    const drag2 = await measureHorizontalDragDelta(page);
    assert.equal(drag2.dx, drag1.dx, `PG-01: 1x drag delta preserved after restart (${drag1.dx} vs ${drag2.dx})`);
    return { countsBefore, countsAfter, drag1, drag2 };
  },
};

export const rop4ProdCases = [rop4ProdShellH4Smoke, rop4ProdRestartPointerDedup];
export const cases = rop4ProdCases;
