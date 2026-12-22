/** rop6-pages (P6-AF): the DEPLOY proof. Boots 회색도시 2 from the BUILT site —
 *  dist/ served by scripts/preview-pages.mjs under the /roomofprey/ GitHub
 *  Pages subpath, at http://127.0.0.1:<port>/roomofprey/?game=6 — with NO
 *  transport shim of any kind. Every byte the game fetches (manifest,
 *  image-index, xlsx/script blobs, title containers, audio) must come out of
 *  the manifest-verified build output over the same static shape GitHub Pages
 *  gives it. If the build dropped a file or the preview served a wrong type or
 *  refused a Range, this case goes red with the failing request named.
 *
 *  Proves, browser-live:
 *  - ?game=6 boots through /roomofprey/ (relative asset resolution under the
 *    subpath; at least one served bytes is a /roomofprey/assets6/containers/
 *    resource-timing entry — pack 6 really streamed from dist);
 *  - the census/tables/script counts the boot reports equal what dist's OWN
 *    manifest.json records (the built site delivers what the record says);
 *  - the title (form 33) paints real container art: parts >= 14, reported
 *    source pixels > 300,000, lit canvas readback > 2,000 (the round-4 proof);
 *  - a real press+release fires New Game (m_pnlTouch_AllOver @0x17dd54) and the
 *    first shipped scene publishes a real Hangul line, read back from
 *    dataset.rop6Text at each tap (no verdict is ever won for free);
 *  - ZERO HTTP failures and zero aborted media elements across the session
 *    (preview types + Range: the .mp3/audio-mpeg and 206 contract).
 *
 *  Run (dist must exist: `node scripts/build.mjs` first):
 *    QA_HEADLESS_CASES=tests/headless/rop6-pages.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { poll } from './helpers.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolvePort(port));
    });
  });
}

async function startPreview(port) {
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'preview-pages.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PAGES_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += String(d); });
  const url = `http://127.0.0.1:${port}/roomofprey/`;
  const t0 = Date.now();
  for (;;) {
    try {
      const r = await fetch(url);
      if (r.ok) { await r.text(); return child; }
    } catch { /* not listening yet */ }
    if (child.exitCode !== null) throw new Error(`preview-pages exited (${child.exitCode}): ${stderr}`);
    if (Date.now() - t0 > 15000) throw new Error(`preview-pages did not answer ${url}: ${stderr}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function stopPreview(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((r) => {
    child.once('exit', r);
    child.kill();
    setTimeout(() => { if (child.exitCode === null) child.kill('SIGKILL'); }, 3000);
  });
}

const hasHangul = (s) => typeof s === 'string' && [...s].some((ch) => {
  const c = ch.codePointAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
});

export const cases = [
  {
    id: 'rop6-pages-title-to-first-line',
    title: 'Built site (dist/) boots 회색도시 2 from /roomofprey/: manifest-verified bytes, painted title art, New Game to the first Hangul line — no shim',
    layer: 'browser-live',
    tags: ['build', 'pages', 'deploy', 'rop6', 'game6'],
    timeoutMs: 180_000,
    run: async (ctx) => {
      const dist = path.join(ROOT, 'dist');
      assert.ok(fs.existsSync(path.join(dist, 'assets6', 'manifest.json')), 'dist/ is built (run node scripts/build.mjs first) — refusing to test a stand-in');
      const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'assets6', 'manifest.json'), 'utf-8'));
      const port = await freePort();
      const child = await startPreview(port);
      const { page } = ctx;
      const httpFailures = [];
      const mediaErrors = [];
      const a6Requests = [];
      // [p6-AX §12] in-flight pack-6 requests. The harness teardown gate
      // (runSingleCase cleanupBody in scripts/qa-headless.mjs:2109-2132 —
      // NOT AX-owned) fails the case on ANY requestfailed / console-error /
      // pageerror captured between run() start and context close — INCLUDING
      // fetches still in flight when stopPreview (below) kills the server.
      // The hub/episode entry streams field art as one fetch PER CUT with no
      // in-flight dedupe (ensureContainer in src/render/rop6/assets.js:177-225
      // checks the filled cache only; ~36 concurrent image17.png fetches in
      // run-20260928-202636-wu2sq — the H-AX9/H-AX10 app defect, loop lane's).
      // The case must therefore DRAIN before it returns (see the drain below).
      let pendingA6 = 0;
      page.on('request', (r) => { if (r.url().includes('/assets6/')) { a6Requests.push(r.url()); pendingA6 += 1; } });
      // Decrements clamp at 0: a completion the 'request' leg never saw
      // (redirect/service-worker edge) must never wedge the drain below.
      page.on('requestfinished', (r) => { if (r.url().includes('/assets6/')) pendingA6 = Math.max(0, pendingA6 - 1); });
      page.on('response', (r) => { if (r.status() >= 400) httpFailures.push(`${r.status()} ${r.url()}`); });
      page.on('requestfailed', (r) => {
        if (r.url().includes('/assets6/')) pendingA6 = Math.max(0, pendingA6 - 1);
        httpFailures.push(`FAILED ${r.url()}`);
      });
      page.on('console', (m) => { if (m.type() === 'error' && /media|audio|Range/i.test(m.text())) mediaErrors.push(m.text()); });
      try {
        const url = `http://127.0.0.1:${port}/roomofprey/?game=6&inspect=1`;
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
        ctx.record({ case: 'rop6-pages', url, audioDecision: manifest.delivery?.audioDecision?.decision ?? 'absent(all)' });
        const st = await poll(page, async () => {
          const s = await page.evaluate(() => {
            const canvas = document.getElementById('game');
            const d = canvas ? canvas.dataset : {};
            let lit = 0;
            try {
              const ctx2 = canvas.getContext('2d');
              const data = ctx2.getImageData(0, 0, canvas.width, canvas.height).data;
              for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
            } catch { lit = -1; }
            return {
              game: d.game ?? null,
              dataPack: document.documentElement.getAttribute('data-pack'),
              shell: !!document.getElementById('rop6-shell'),
              rop6State: d.rop6State ?? null,
              rop6Refusal: d.rop6Refusal ?? null,
              rop6Surface: d.rop6Surface ?? null,
              rop6Census: d.rop6Census ?? null,
              rop6Tables: d.rop6Tables ?? null,
              rop6Script: d.rop6Script ?? null,
              rop6Entry: d.rop6Entry ?? null,
              rop6Title: d.rop6Title ?? null,
              rop6Paint: d.rop6Paint ?? null,
              rop6PaintLive: d.rop6PaintLive ?? null,
              rop6AccountLoad: d.rop6AccountLoad ?? null,
              rop6Fire: d.rop6Fire ?? null,
              rop6Play: d.rop6Play ?? null,
              rop6Text: d.rop6Text ?? null,
              canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null, lit },
            };
          });
          // Form 33 first paints the entrance animation. Check the same
          // settled offline frame as the source-mode title test.
          const painted = /^9\/\d+$/.test(s.rop6Paint) && /^5\/\d+$/.test(s.rop6PaintLive);
          const settled = s.rop6State === 'refused' || (s.rop6State === 'title' && painted);
          return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} paint=${s.rop6Paint} live=${s.rop6PaintLive}` };
        }, { timeoutMs: 120000, describe: 'built-site game-6 settles to a painted title or a named refusal' });
        if (st.rop6State === 'refused') throw new Error(`built-site game-6 refused to boot: ${st.rop6Refusal}`);
        ctx.record({ settleState: st });
        assert.equal(st.game, '6', '?game=6 routes the pack-6 arm from the built site');
        assert.equal(st.dataPack, '6', 'html[data-pack=6]');
        assert.ok(st.shell, '#rop6-shell mounted');
        assert.equal(st.rop6Census, `${manifest.counts.fttContainers}/${manifest.counts.imageSets}/${manifest.counts.nonPng.mp3}`, 'the boot census equals what dist/manifest.json records');
        assert.equal(st.rop6Tables, '34/13455', 'tables sheet count + SOUND rows');
        assert.equal(st.rop6Script, '367/39618/303665', 'script chunks/blocks/commands');
        assert.equal(st.rop6Entry, '1->1001:absent', 'pack-6 entry (block 1 forwards to the deleted scene 1001)');
        const [sw, sh] = String(st.rop6Surface).split('x').map(Number);
        assert.ok(sw > 0 && sh > 0 && st.canvas.w === sw && st.canvas.h === sh, 'canvas mounts 1:1 to the live surface');
        assert.match(String(st.rop6Title), /^ready:16\/9\/9\/\d+$/, 'form 33 title art mounted');
        const [parts, pixels] = String(st.rop6Paint).split('/').map(Number);
        const [liveParts, livePixels] = String(st.rop6PaintLive).split('/').map(Number);
        assert.equal(st.rop6AccountLoad, 'hidden:flag0', 'offline title hides the account load button');
        assert.equal(parts, 9, 'settled background parts');
        assert.equal(liveParts, 5, 'settled vignette, logo and touch prompt');
        assert.ok(pixels > 300000 && livePixels > 300000 && st.canvas.lit > 2000,
          `real container art painted on the built site: static=${st.rop6Paint} live=${st.rop6PaintLive} lit=${st.canvas.lit}`);
        const a6 = [...a6Requests];
        ctx.record({ a6Count: a6.length, a6Sample: a6.slice(0, 8) });
        assert.ok(a6.every((n) => n.includes('/roomofprey/assets6/')), `every pack-6 fetch rides the /roomofprey/ subpath out of dist/ (saw: ${JSON.stringify(a6.slice(0, 6))})`);
        assert.ok(a6.some((n) => n.includes('/assets6/containers/')), `pack 6 image bytes streamed from assets6/containers/ out of dist/ (saw ${a6.length} pack-6 fetches: ${JSON.stringify(a6.slice(0, 8))})`);
        assert.ok(a6.some((n) => n.endsWith('.bin')), 'pack 6 manifest-named blobs (.bin) streamed out of dist/');
        assert.ok(a6.length >= 5, `the boot fetched ${a6.length} manifest-named assets6 resources from dist/`);
        // New Game by a real press+release inside the all-touch title.
        const box = await page.locator('#game').boundingBox();
        const cx = Math.round(box.x + box.width / 2);
        const cy = Math.round(box.y + box.height / 2);
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.up();
        // [p6-AS step 7] the title tap lands on the MainMenu hub
        // (CreateNextMenu -> MainMenu @0x191e6c); the hub's episode twin
        // (design 247,340) enters the episode screen, entry-new arms it, and
        // playEntry runs the AJ entry tail — the same entry code, via the hub.
        // [p6-AX step 14] H-AS11: a fresh run stops at the first-run
        // ScreenRate screen (form 31) BEFORE the hub, exactly as the device
        // does — poll for screenrate-shown vs hub, and on screenrate route
        // the leg with two REAL canvas taps at the LIVE cell centres
        // (mirrors rop6TitleToHub in tests/headless/rop6-cases.mjs).
        const leg = await poll(page, async () => {
          const s = await page.evaluate(() => {
            const d = document.getElementById('game')?.dataset ?? {};
            return { state: d.rop6State ?? null, hub: d.rop6Mainmenu ?? null, fire: d.rop6Fire ?? null, rate: d.rop6ScreenRate ?? null };
          });
          if (s.state === 'screenrate' && /^shown:31:/.test(String(s.rate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
          if (s.state === 'mainmenu' && /^hub:\d+:/.test(String(s.hub ?? ''))) return { ok: true, value: { ...s, leg: 'hub' } };
          return { ok: false, detail: `state=${s.state} hub=${s.hub} fire=${s.fire} rate=${s.rate ?? '-'}` };
        }, { timeoutMs: 20000, describe: 'the built-site title tap ran StateCheck (first-run screenrate or hub skip)' });
        assert.equal(leg.fire, 'fire', 'the title tap fired the all-touch handler');
        if (leg.leg === 'screenrate') {
          // Fresh: type-1 + decision, both REAL canvas taps at the LIVE cell
          // centres (preselect is fullview 1 on a fresh store, so the select
          // is the device no-op and the present never churns downstream).
          const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
          assert.ok(cells.touch1 && cells.touchDecision, `form 31 cells live (${JSON.stringify(cells).slice(0, 120)})`);
          const boxLive = await page.locator('#game').boundingBox();
          const cwLive = await page.evaluate(() => document.getElementById('game')?.width ?? 0);
          const chLive = await page.evaluate(() => document.getElementById('game')?.height ?? 0);
          const tapDesign = async (dx, dy) => {
            await page.mouse.move(boxLive.x + (dx * cwLive) / 1280, boxLive.y + (dy * chLive) / 768);
            await page.mouse.down();
            await page.mouse.up();
          };
          await tapDesign(cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
          await poll(page, async () => {
            const fire = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Fire ?? null);
            return fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: fire } : { ok: false, detail: `fire=${fire}` };
          }, { timeoutMs: 20000, describe: 'the type-1 tap selected (release-inside @0x1781c8)' });
          await tapDesign(cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
          ctx.record({ helper: 'pagesTitleToHub:screenrate', cells });
        }
        const hub = await poll(page, async () => {
          const s = await page.evaluate(() => {
            const d = document.getElementById('game')?.dataset ?? {};
            return { state: d.rop6State ?? null, hub: d.rop6Mainmenu ?? null, fire: d.rop6Fire ?? null };
          });
          // [p6-AS step 8] AV21: the poll must wait for the HUB MOUNT, not
          // only state == mainmenu (app.js sets state @25985 before
          // rop6HubEnsure @25995 — the hub is null while form 25 unready).
          const mounted = s.state === 'mainmenu' && /^hub:\d+:/.test(String(s.hub ?? ''));
          return mounted ? { ok: true, value: s } : { ok: false, detail: `state=${s.state} hub=${s.hub} fire=${s.fire}` };
        }, { timeoutMs: 20000, describe: 'the built-site title tap entered the main-menu hub' });
        assert.match(String(hub.hub), /^hub:\d+:/, 'the hub mounted over live loop state');
        await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
        const cw = await page.evaluate(() => document.getElementById('game')?.width ?? 0);
        const chh = await page.evaluate(() => document.getElementById('game')?.height ?? 0);
        await page.mouse.move(box.x + (247 * cw) / 1280, box.y + (340 * chh) / 768);
        await page.mouse.down();
        await page.mouse.up();
        const ep = await poll(page, async () => {
          const s = await page.evaluate(() => {
            const d = document.getElementById('game')?.dataset ?? {};
            return { state: d.rop6State ?? null, hit: d.rop6MainmenuHit ?? null };
          });
          return s.state === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.state} hit=${s.hit}` };
        }, { timeoutMs: 20000, describe: 'the hub episode tap entered the episode screen' });
        assert.equal(ep.hit, 'episode', 'the canvas tap hit the episode twin');
        await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
        const arm = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('new'));
        assert.equal(arm.started, true, 'entry-new arms the episode (mode-4 StartGame intent @0x188262-70)');
        await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.playEntry());
        const after = await poll(page, async () => {
          const s = await page.evaluate(() => {
            const d = document.getElementById('game')?.dataset ?? {};
            return { state: d.rop6State ?? null, fire: d.rop6Fire ?? null, play: d.rop6Play ?? null, text: d.rop6Text ?? null, block: d.rop6Block ?? null };
          });
          return s.state === 'play' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.fire} state=${s.state}` };
        }, { timeoutMs: 20000, describe: 'the hub entry reached the milestone scene' });
        assert.equal(after.state, 'play', 'New Game started the interpreter from dist/');
        assert.equal(after.block, '2009', 'fresh: the hub entry reached the milestone scene');
        assert.match(String(after.play), /^running:/, 'a shipped scene block is running');
        let line = after.text;
        for (let i = 0; i < 60 && !hasHangul(line); i += 1) {
          await page.mouse.move(cx, cy);
          await page.mouse.down();
          await page.mouse.up();
          await page.waitForTimeout(40);
          line = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Text ?? '');
          const p = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Play ?? '');
          if (/^(seam|done|refused):/.test(String(p))) break;
        }
        assert.ok(hasHangul(line), `the first Hangul line is on screen from the built site (${JSON.stringify(String(line).slice(0, 40))})`);
        ctx.record({ case: 'rop6-pages', line: String(line).slice(0, 60), play: after.play, servedAssets6: a6.length });
        // [p6-AX §12] DRAIN: wait until no pack-6 fetch is in flight (sustained
        // 1s of quiet, bounded 60s) BEFORE the case returns, so the finally's
        // stopPreview kills an idle server and the harness teardown gate sees
        // no kill-caused requestfailed/console errors. The burst source is the
        // H-AX9/H-AX10 per-cut duplicate fetch (loop lane's); the drain makes
        // the case deterministic with or without that fix.
        {
          const t0 = Date.now();
          let quietSince = pendingA6 === 0 ? t0 : null;
          for (;;) {
            if (pendingA6 === 0) {
              if (quietSince === null) quietSince = Date.now();
              if (Date.now() - quietSince >= 1000) break;
            } else {
              quietSince = null;
            }
            if (Date.now() - t0 > 60000) break; // bounded: record, never hang
            await page.waitForTimeout(100);
          }
          ctx.record({ case: 'rop6-pages-drain', pendingA6, drainMs: Date.now() - t0, settled: pendingA6 === 0 });
        }
        // [p6-AX §12] duplicate-fetch census (evidence for the H-AX10 hunk):
        // one fetch per container is the device shape; per-cut refetches of
        // the same container are the app defect. Recorded, never asserted.
        {
          const perUrl = new Map();
          for (const u of a6Requests) perUrl.set(u, (perUrl.get(u) ?? 0) + 1);
          const top = [...perUrl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
            .map(([url, count]) => ({ url: url.slice(url.indexOf('/assets6/')), count }));
          ctx.record({ case: 'rop6-pages-dupes', a6Total: a6Requests.length, a6Unique: perUrl.size, top });
        }
        const failures = [...httpFailures, ...mediaErrors];
        assert.deepEqual(failures, [], 'no HTTP failures and no media aborts: the preview served every pack-6 byte with the right type (mp3/audio-mpeg) and Range support');
        return { title: st.rop6Title, paint: st.rop6Paint, lit: st.canvas.lit, line: String(line).slice(0, 40), servedAssets6: a6.length };
      } finally {
        await stopPreview(child);
      }
    },
  },
  {
    // [p6-EB step 2] the device-exact coupon-flow entry to the bridge debug
    // console: boot -> hub -> episode screen -> coupon AddBtn (real taps) ->
    // form 37 -> type the token -> submit (task 48, bridge 4106s) -> the
    // coupon-verify URL opens through the gate (gate 3: VerifyCouponA.aspx)
    // -> the console is on screen (canvas ink) -> status shows the real
    // state -> clear all -> the episode menu lists every story (J1 totals).
    id: 'rop6-coupon-console-entry',
    title: 'Coupon flow opens the bridge console: AddBtn -> form 37 -> token -> submit -> console ink -> status -> clear all lists every story',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'coupon', 'console'],
    timeoutMs: 180_000,
    run: async (ctx) => {
      const dist = path.join(ROOT, 'dist');
      assert.ok(fs.existsSync(path.join(dist, 'assets6', 'manifest.json')), 'dist/ is built (run node scripts/build.mjs first) — refusing to test a stand-in');
      const port = await freePort();
      const child = await startPreview(port);
      const { page } = ctx;
      const httpFailures = [];
      const mediaErrors = [];
      const a6Requests = [];
      let pendingA6 = 0;
      page.on('request', (r) => { if (r.url().includes('/assets6/')) { a6Requests.push(r.url()); pendingA6 += 1; } });
      page.on('requestfinished', (r) => { if (r.url().includes('/assets6/')) pendingA6 = Math.max(0, pendingA6 - 1); });
      page.on('response', (r) => { if (r.status() >= 400) httpFailures.push(`${r.status()} ${r.url()}`); });
      page.on('requestfailed', (r) => {
        if (r.url().includes('/assets6/')) pendingA6 = Math.max(0, pendingA6 - 1);
        httpFailures.push(`FAILED ${r.url()}`);
      });
      page.on('console', (m) => { if (m.type() === 'error' && /media|audio|Range/i.test(m.text())) mediaErrors.push(m.text()); });
      try {
        const url = `http://127.0.0.1:${port}/roomofprey/?game=6&inspect=1`;
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
        const ds = (key) => page.evaluate((k) => document.getElementById('game')?.dataset?.[k] ?? null, key);
        await poll(page, async () => {
          const s = { state: await ds('rop6State'), paint: await ds('rop6Paint') };
          const ok = s.state === 'title' && /^\d+\/\d+$/.test(String(s.paint ?? ''));
          return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.state} paint=${s.paint ?? '-'}` };
        }, { timeoutMs: 120000, describe: 'coupon entry: built-site game-6 settles to a painted title' });
        // New Game by a real press+release inside the all-touch title.
        {
          const box = await page.locator('#game').boundingBox();
          await page.mouse.move(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
          await page.mouse.down();
          await page.mouse.up();
        }
        // First-run screenrate or hub skip (mirrors the title case leg).
        const leg = await poll(page, async () => {
          const s = { state: await ds('rop6State'), hub: await ds('rop6Mainmenu'), rate: await ds('rop6ScreenRate') };
          if (s.state === 'screenrate' && /^shown:31:/.test(String(s.rate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
          if (s.state === 'mainmenu' && /^hub:\d+:/.test(String(s.hub ?? ''))) return { ok: true, value: { ...s, leg: 'hub' } };
          return { ok: false, detail: `state=${s.state} hub=${s.hub} rate=${s.rate ?? '-'}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: title tap ran StateCheck' });
        const tapDesign = async (dx, dy) => {
          const boxLive = await page.locator('#game').boundingBox();
          const cwLive = await page.evaluate(() => document.getElementById('game')?.width ?? 0);
          const chLive = await page.evaluate(() => document.getElementById('game')?.height ?? 0);
          await page.mouse.move(boxLive.x + (dx * cwLive) / 1280, boxLive.y + (dy * chLive) / 768);
          await page.mouse.down();
          await page.mouse.up();
        };
        if (leg.leg === 'screenrate') {
          const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
          await tapDesign(cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
          await poll(page, async () => {
            const fire = await ds('rop6Fire');
            return fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: fire } : { ok: false, detail: `fire=${fire}` };
          }, { timeoutMs: 20000, describe: 'coupon entry: screenrate type-1 selected' });
          await tapDesign(cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
        }
        await poll(page, async () => {
          const s = { state: await ds('rop6State'), hub: await ds('rop6Mainmenu') };
          const mounted = s.state === 'mainmenu' && /^hub:\d+:/.test(String(s.hub ?? ''));
          return mounted ? { ok: true, value: s } : { ok: false, detail: `state=${s.state} hub=${s.hub}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: hub mounted' });
        await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
        // The hub episode twin (design 247,340) enters the episode screen.
        await tapDesign(247, 340);
        await poll(page, async () => {
          const s = { state: await ds('rop6State'), hit: await ds('rop6MainmenuHit') };
          return s.state === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.state} hit=${s.hit}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: hub episode tap entered the episode screen' });
        await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
        // The coupon forms warm at episode entry; wait for both + info.
        await poll(page, async () => {
          const f = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.forms());
          const ok = f.f28 === 'ready' && f.f37 === 'ready' && f.info === true;
          return ok ? { ok: true, value: f } : { ok: false, detail: `forms=${JSON.stringify(f)}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: form 28 + form 37 ready' });
        // The coupon AddBtn twin (design 107,350 = form-28 touch centre)
        // opens the Recommend form (form 37) — AddBtn @0x186cf9 has no
        // guards, unlike the hub invite gate (inviteCount>0).
        await tapDesign(107, 350);
        await poll(page, async () => {
          const c = await ds('rop6Coupon');
          return c === 'recommend:shown' ? { ok: true, value: c } : { ok: false, detail: `rop6Coupon=${c}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: AddBtn opened form 37' });
        // Type the token into the live field (a real tap focuses it first).
        await tapDesign(741, 224);
        await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 10000 });
        await page.locator('#rop6-eb-field').click();
        await page.keyboard.type('TOKEN9');
        const field = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.state().field);
        assert.equal(field, 'TOKEN9', 'the token reached the [RM+0x14c] mirror');
        // Submit by a real tap: task 48 fires (bridge 4106s) and the
        // coupon-verify URL opens through the gate -> console on screen.
        await tapDesign(1052, 224);
        await poll(page, async () => {
          const c = await ds('rop6Console');
          return c === 'open' ? { ok: true, value: c } : { ok: false, detail: `rop6Console=${c}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: submit opened the console through the gate' });
        const tapRec = await ds('rop6CouponTap');
        assert.match(String(tapRec), /^recommend:m_pnlTouch_SendToServerBtn:submit:4106$/, `submit recorded with the 4106 answer (${tapRec})`);
        // The console is on screen: real dialog ink on the canvas.
        const ink = await page.evaluate(() => {
          const canvas = document.getElementById('game');
          const sx = canvas.width / 1280;
          const sy = canvas.height / 768;
          const x0 = Math.floor(190 * sx);
          const y0 = Math.floor(84 * sy);
          const w = Math.floor(900 * sx);
          const h = Math.floor(600 * sy);
          const data = canvas.getContext('2d').getImageData(x0, y0, w, h).data;
          let lit = 0;
          for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
          return { lit, sampled: Math.ceil(data.length / 16) };
        });
        assert.ok(ink.lit > 1000, `the console dialog paints real ink (lit=${ink.lit}/${ink.sampled})`);
        ctx.record({ case: 'rop6-coupon-console-ink', lit: ink.lit, sampled: ink.sampled });
        // status shows the real state through the surface.
        await page.locator('#rop6-eb-cmd').click();
        await page.keyboard.type('status');
        await page.keyboard.press('Enter');
        const stOut = await poll(page, async () => {
          const o = await ds('rop6ConsoleOut');
          return /^STATUS:[1-9]\d*$/.test(String(o ?? '')) ? { ok: true, value: o } : { ok: false, detail: `rop6ConsoleOut=${o}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: status answered with a real body' });
        const lastBody = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Console.state().last.body);
        assert.ok(String(lastBody).includes('/6'), `status p1 carries the live done6 slot (${String(lastBody).slice(0, 60)})`);
        // clear all dismisses the console and lists every story (J1 totals).
        await page.locator('#rop6-eb-cmd').fill('clear all');
        await page.keyboard.press('Enter');
        await poll(page, async () => {
          const c = await ds('rop6Console');
          return c === 'closed:RESTART' ? { ok: true, value: c } : { ok: false, detail: `rop6Console=${c}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: clear all ran the applier' });
        const totals = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.menuTotals());
        assert.deepEqual({ listed: totals.listed, tabs: totals.tabs }, { listed: 94, tabs: 6 }, `clear all lists every story (${JSON.stringify(totals)})`);
        assert.equal(totals.mains3, totals.mains, 'every main episode cleared (state 3)');
        // Close the recommend form by its real twin; the console cmd input
        // hid with the terminal dismiss.
        await tapDesign(178, 131);
        await poll(page, async () => {
          const c = await ds('rop6Coupon');
          return c === 'closed:close-twin' ? { ok: true, value: c } : { ok: false, detail: `rop6Coupon=${c}` };
        }, { timeoutMs: 20000, describe: 'coupon entry: close twin dismissed form 37' });
        assert.equal(await page.locator('#rop6-eb-cmd').isHidden(), true, 'the cmd input hid with the terminal dismiss');
        ctx.record({ case: 'rop6-coupon-console', status: stOut, totals });
        // [p6-AX §12] DRAIN before return (same teardown-gate discipline as
        // the title case: sustained 1s of fetch quiet, bounded 60s).
        {
          const t0 = Date.now();
          let quietSince = pendingA6 === 0 ? t0 : null;
          for (;;) {
            if (pendingA6 === 0) {
              if (quietSince === null) quietSince = Date.now();
              if (Date.now() - quietSince >= 1000) break;
            } else {
              quietSince = null;
            }
            if (Date.now() - t0 > 60000) break;
            await page.waitForTimeout(100);
          }
          ctx.record({ case: 'rop6-coupon-console-drain', pendingA6, drainMs: Date.now() - t0, settled: pendingA6 === 0 });
        }
        const failures = [...httpFailures, ...mediaErrors];
        assert.deepEqual(failures, [], 'no HTTP failures and no media aborts across the coupon entry');
        return { console: 'open', status: stOut, totals, servedAssets6: a6Requests.length };
      } finally {
        await stopPreview(child);
      }
    },
  },
];
