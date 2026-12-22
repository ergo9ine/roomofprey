/** RoP6 (game pack 6) save-transfer browser case: export -> clear -> import
 *  rejected -> undo no-op. [p6-DC] (owns this module; P6-AX folds it into the
 *  registries later).
 *
 *  REGISTRATION (runs WITHOUT editing the shared registries):
 *    QA_HEADLESS_CASES=tests/headless/rop6-dc-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *
 *  What it proves, browser-live — ONE terminal console command per boot (the
 *  latched console cannot re-show without a fresh gate event, so each leg
 *  reboots and re-enters through the shipped coupon flow):
 *  - boot -> hub -> episode -> coupon AddBtn -> form 37 -> token submit
 *    (task 48 -> the answered 4106) -> console (the shipped EB entry). PG1:
 *    the answered 4106 is guest-routed (OnHttpSuccess), so the host HTTP
 *    overlay must NEVER show on any entry — a quiet window after every
 *    console entry fails on any http surface or queued report (the detail
 *    shape itself is proven byte-exact in tests/rop6-savearchive.test.js);
 *  - console `export save` fires a REAL download event with the device
 *    filename; the downloaded bytes (captured live from the Blob the anchor
 *    click rode — the harness context takes no acceptDownloads) carry the
 *    device manifest shape (manifest first, game/a + game/d_%03d per episode + files/*);
 *  - console `clear all` mutates live state (94 listed / 6 tabs) AND commits
 *    it to disk at the RESTART head: after an explicit reboot the envelope
 *    still carries the cleared bytes and the boot reinstalls them;
 *  - the shipped build's save import cannot accept its own exports: console
 *    `import save` + a real file chooser shows the device's E_NOT_ALLOWED
 *    result (R_OPEN_FAIL_TITLE + string@0x3223, no restart), the envelope
 *    and totals are untouched, and no undo slot appears;
 *  - console `undo import` with no import ever having happened is the
 *    device's title+msg no-op (0x324c + 0x324b), no restart;
 *  - the state projection is the canonical envelope minus the write clock
 *    (savedAtMs) and the vm write-provenance (frame/via/auto): every state
 *    payload byte is compared, and the resume block stays compared;
 *  - the fatal overlay never shows (no loop error in this flow) and no
 *    RST-only decline went unwired.
 *
 *  Rules honoured: node assert + Playwright page API only; throw on a failed
 *  assertion; no fabricated pass/skip. Dialog buttons are REAL canvas taps at
 *  the paint module's published hit rects.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withTempDir } from '../../scripts/lib/node-resources.mjs';
import { poll } from './helpers.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';
import { rop6ArchiveExportSave, rop6ArchiveStage, rop6ArchiveZipList } from '../../src/packs/rop6/core/save-archive.js';
import { rop6SaveSlotView, rop6DFileName } from '../../src/packs/rop6/core/save.js'; // [P6-C09] the v1 projection of the default episode's D file

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');

async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

/** Canonical JSON (sorted keys, recursive): the envelope rebuilds from the
 *  applied stores, so key ORDER differs across the round-trip while every
 *  payload must be identical. */
function dcCanon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(dcCanon).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${dcCanon(v[k])}`).join(',')}}`;
}

const shaHex = (s) => crypto.createHash('sha256').update(s ?? '', 'utf8').digest('hex');

function dcOracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop6-shell');
    return {
      game: d.game ?? null,
      shell: !!shell,
      rop6State: d.rop6State ?? null,
      rop6Resume: d.rop6Resume ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Coupon: d.rop6Coupon ?? null,
      rop6CouponTap: d.rop6CouponTap ?? null,
      rop6Console: d.rop6Console ?? null,
      rop6ConsoleOut: d.rop6ConsoleOut ?? null,
      rop6Transfer: d.rop6Transfer ?? null,
      rop6TransferTap: d.rop6TransferTap ?? null,
      rop6TransferFile: d.rop6TransferFile ?? null,
      rop6TransferToast: d.rop6TransferToast ?? null,
      rop6TransferMaintenance: d.rop6TransferMaintenance ?? null,
      transferState: (() => {
        try {
          return shell._rop6Transfer.state();
        } catch {
          return null;
        }
      })(),
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function dcMenuTotals(page) {
  return page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.menuTotals());
}

async function dcMaintenance(page) {
  return page.evaluate(() => document.getElementById('rop6-shell')._rop6Transfer.maintenanceStatus());
}

/** The disk snapshot: the envelope's STATE projection (every state payload
 *  byte compared; the write clock savedAtMs and the vm write-provenance
 *  frame/via/auto excluded — they name the flush, not the state — while the
 *  vm resume block stays compared). The pos key is evidence only (its frame
 *  counter advances every flush by design). */
async function dcSnapshot(page) {
  const raw = await page.evaluate(() => {
    let env = null;
    let pos = null;
    try {
      env = window.localStorage.getItem('roomofprey6.save');
    } catch { /* private mode */ }
    try {
      pos = window.localStorage.getItem('roomofprey6.pos');
    } catch { /* private mode */ }
    return { env, pos };
  });
  // [P6-C09] the envelope is v2 (shared A + one D file per episode): the state projection is the default
  // (K-lane) episode's v1 view, so `d`/`vm` keep meaning "the flushed D payload/position".
  const parsed = raw.env ? rop6SaveSlotView(JSON.parse(raw.env)) : null;
  let posBlock = null;
  try {
    posBlock = raw.pos ? JSON.parse(raw.pos).block ?? null : null;
  } catch { posBlock = null; }
  const projected = parsed ? { ...parsed } : null;
  if (projected) {
    delete projected.savedAtMs;
    try {
      const vmJson = JSON.parse(Buffer.from(String(projected.vm || ''), 'base64').toString('utf8'));
      projected.vm = { block: vmJson.block ?? null, clear: vmJson.clear ?? null };
    } catch {
      projected.vm = null;
    }
  }
  return {
    canon: dcCanon(projected),
    hash: shaHex(dcCanon(projected)),
    a: parsed && typeof parsed.a === 'string' ? parsed.a : null,
    d: parsed && typeof parsed.d === 'string' ? parsed.d : null,
    srv: parsed && typeof parsed.srv === 'string' ? parsed.srv : null,
    // [P6-C09] the device file name of the default (K-lane) episode's D file (GetNewFileName(1,epi) @0x1ef81c = d_%03d)
    dName: parsed ? rop6DFileName(Number.isInteger(parsed.epi?.n) ? parsed.epi.n : -1) : null,
    env: parsed,
    posBlock,
  };
}

async function dcSettle(page) {
  return poll(page, async () => {
    const s = await dcOracle(page);
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || s.rop6State === 'title';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to title / play / refusal' });
}

async function dcBootToTitle(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  // (The assets6 shim is installed once per case; routes persist across gotos.)
  await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
  return dcSettle(page);
}

/** Tap a restarting result-OK and ride the page's OWN reload (a goto here
 *  would abort the in-flight reload and trip the harness error gate). */
async function dcTapResultOk(page) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }),
    dcTapHit(page, 'result-ok'),
  ]);
  return dcSettle(page);
}

async function dcTapDesign(page, dx, dy) {
  const box = await page.locator('#game').boundingBox();
  const cw = await page.evaluate(() => document.getElementById('game')?.width ?? 0);
  const ch = await page.evaluate(() => document.getElementById('game')?.height ?? 0);
  await page.mouse.move(box.x + (dx * cw) / 1280, box.y + (dy * ch) / 768);
  await page.mouse.down();
  await page.mouse.up();
}

async function dcTitleToHub(page) {
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await dcOracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && /^hub:\d+:/.test(String(s.rop6Mainmenu ?? ''))) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu} rate=${s.rop6ScreenRate ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'title tap ran StateCheck' });
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    await dcTapDesign(page, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await dcOracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'type-1 tap selected' });
    await dcTapDesign(page, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const s = await dcOracle(page);
    const mounted = s.rop6State === 'mainmenu' && /^hub:\d+:/.test(String(s.rop6Mainmenu ?? ''));
    return mounted ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu}` };
  }, { timeoutMs: 20000, describe: 'hub mounted' });
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
  return hub;
}

async function dcHubToEpisode(page) {
  await dcTapDesign(page, 247, 340);
  const ep = await poll(page, async () => {
    const s = await dcOracle(page);
    return s.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hit=${s.rop6MainmenuHit}` };
  }, { timeoutMs: 20000, describe: 'episode screen entered' });
  assert.equal(ep.rop6MainmenuHit, 'episode', 'the canvas tap hit the episode twin');
  await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
  return ep;
}

/** The shipped EB coupon entry (mirrors rop6-coupon-console-entry): forms ->
 *  AddBtn -> form 37 -> token -> submit (4106) -> console open. */
async function dcCouponEntry(page) {
  await poll(page, async () => {
    const f = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.forms());
    const ok = f.f28 === 'ready' && f.f37 === 'ready' && f.info === true;
    return ok ? { ok: true, value: f } : { ok: false, detail: `forms=${JSON.stringify(f)}` };
  }, { timeoutMs: 20000, describe: 'coupon forms ready' });
  await dcTapDesign(page, 107, 350);
  await poll(page, async () => {
    const s = await dcOracle(page);
    return s.rop6Coupon === 'recommend:shown' ? { ok: true, value: s } : { ok: false, detail: `rop6Coupon=${s.rop6Coupon}` };
  }, { timeoutMs: 20000, describe: 'AddBtn opened form 37' });
  await dcTapDesign(page, 741, 224);
  await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('#rop6-eb-field').click();
  await page.keyboard.type('TOKEN9');
  const field = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.state().field);
  assert.equal(field, 'TOKEN9', 'the token reached the field mirror');
  await dcTapDesign(page, 1052, 224);
  await poll(page, async () => {
    const s = await dcOracle(page);
    return s.rop6Console === 'open' ? { ok: true, value: s } : { ok: false, detail: `rop6Console=${s.rop6Console}` };
  }, { timeoutMs: 20000, describe: 'submit opened the console through the gate' });
  const tapRec = (await dcOracle(page)).rop6CouponTap;
  assert.match(String(tapRec), /^recommend:m_pnlTouch_SendToServerBtn:submit:4106$/, `submit recorded with the 4106 answer (${tapRec})`);
}

async function dcEnterConsole(ctx) {
  const { page } = ctx;
  await dcTitleToHub(page);
  await dcHubToEpisode(page);
  await dcCouponEntry(page);
}

async function dcTapHit(page, hitId, timeoutMs = 20000) {
  const hit = await poll(page, async () => {
    const s = await dcOracle(page);
    const hits = (s.transferState && s.transferState.hits) || [];
    const found = hits.find((h) => h.id === hitId);
    return found ? { ok: true, value: found } : { ok: false, detail: `hits=${hits.map((h) => h.id).join(',') || 'none'} transfer=${s.rop6Transfer}` };
  }, { timeoutMs, describe: `hit ${hitId} published` });
  await dcTapDesign(page, hit.x + (hit.w >> 1), hit.y + (hit.h >> 1));
  return hit;
}

async function dcCmd(page, text) {
  await page.locator('#rop6-eb-cmd').fill(text);
  await page.keyboard.press('Enter');
}

/** PG1: answered application results — even nonzero (task-48 4106) — are
 *  routed by the guest's OnHttpSuccess partition, never the host HTTP
 *  overlay (which fires only on transport/parse failure, rec.failed). The
 *  console opens through gate 3 only AFTER the submit's 4106 lands, so at
 *  every call site the decline is already answered: hold a quiet window
 *  and fail on ANY host HTTP surface or queued report. */
async function dcAssertNoHttp(ctx, tag) {
  const { page } = ctx;
  const t0 = Date.now();
  while (Date.now() - t0 < 5000) {
    const o = await dcOracle(page);
    const t = String(o.rop6Transfer ?? '');
    const http = o.transferState ? o.transferState.http : null;
    if (/http:\d+/.test(t) || http) {
      const detail = http ? String(http.detail).slice(0, 200) : '';
      throw new Error(`${tag}: the host HTTP overlay showed for an answered decline (transfer=${t} detail=${detail})`);
    }
    await page.waitForTimeout(250);
  }
  const s = await dcOracle(page);
  assert.equal(s.transferState ? s.transferState.http : 'missing', null, `${tag}: no HTTP surface after the quiet window`);
  assert.equal(s.transferState ? s.transferState.queued : -1, 0, `${tag}: the HTTP queue stayed empty`);
  ctx.record({ case: 'rop6-dc-transfer', helper: `${tag}:noHttp`, transfer: String(s.rop6Transfer) });
}

export const cases = [
  {
    id: 'rop6-dc-transfer',
    title: 'Game pack 6 save transfer: console export downloads a device-shaped archive, clear-all commits at RESTART, import is rejected with the device text, undo is a no-op (real taps + real file hand-off)',
    layer: 'browser-live',
    tags: ['transfer', 'save', 'console', 'rop6', 'game6'],
    timeoutMs: 240_000,
    run: async (ctx) => {
      const { page } = ctx;
      await installAssets6Shim(page);
      await page.goto(`${String(ctx.baseUrl).replace(/\/+$/, '')}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      // BOOT 1: entry (the answered 4106 stays guest-routed, PG1) + export save.
      const st0 = await dcBootToTitle(ctx);
      if (st0.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st0.rop6Refusal}`);
      await dcEnterConsole(ctx);
      ctx.record({ case: 'rop6-dc-transfer', boot: 1, resume: st0.rop6Resume });
      await dcAssertNoHttp(ctx, 'boot1');
      const mnt0 = await dcMaintenance(page);
      assert.equal(mnt0, '이전 세이브로 되돌리기: 없음', 'no undo slot before anything');
      // The harness context takes no acceptDownloads: capture the live Blob
      // the anchor click rides, and prove the download event separately.
      await page.evaluate(() => {
        window.__dcBlobs = [];
        if (!URL.__dcHooked) {
          URL.__dcHooked = true;
          const orig = URL.createObjectURL;
          URL.createObjectURL = function (b) {
            try {
              window.__dcBlobs.push(b);
            } catch { /* capture is best-effort */ }
            return orig.call(this, b);
          };
        }
      });
      const dlPromise = page.waitForEvent('download', { timeout: 30000 });
      await dcCmd(page, 'export save');
      const download = await dlPromise;
      const fileName = download.suggestedFilename();
      assert.match(fileName, /^cityofmist2-save-\d{8}-\d{6}\.zip$/, 'the device filename shape');
      const zipB64 = await page.evaluate(async () => {
        const blobs = window.__dcBlobs || [];
        if (!blobs.length) return null;
        const buf = await blobs[blobs.length - 1].arrayBuffer();
        const u8 = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
        return btoa(bin);
      });
      assert.ok(zipB64 && zipB64.length > 200, 'the export blob was captured live from the anchor click');
      const zipBytes = Buffer.from(zipB64, 'base64');
      const exported = await poll(page, async () => {
        const o = await dcOracle(page);
        const dd = o.transferState && o.transferState.dialog;
        return dd && dd.kind === 'result' && dd.title === '파일 저장 완료'
          ? { ok: true, value: dd }
          : { ok: false, detail: `transfer=${o.rop6Transfer}` };
      }, { timeoutMs: 30000, describe: 'the export result showed' });
      assert.equal(exported.message, '전체 진행 상황을 저장했습니다.', 'the device export-done body');
      assert.equal(exported.restartAfter, true, 'export reboots on OK');
      ctx.record({ helper: 'exportSave', file: fileName, bytes: zipBytes.length });
      // Node-side: the downloaded bytes carry the device manifest shape
      // (manifest first, game/a + game/d_%03d per episode + files/*) — and, exactly like on
      // the device, staging them throws E_NOT_ALLOWED (string@0x3223): the
      // shipped build's save import cannot accept its own exports.
      const h1pre = await dcSnapshot(page);
      assert.ok(h1pre.a && h1pre.a.length > 100, 'the flushed envelope carries the A file');
      assert.ok(h1pre.d && h1pre.d.length > 100, 'the flushed envelope carries the D payload');
      assert.ok(h1pre.srv && h1pre.srv.length > 100, 'the flushed envelope carries the server snapshot');
      const zipU8 = new Uint8Array(zipBytes);
      const entryNames = rop6ArchiveZipList(zipU8).map((e) => e.name);
      assert.equal(entryNames[0], 'manifest.txt', 'the manifest rides first');
      // [P6-C09] one game/d_%03d per episode file (the device's own D file names), not the port's old game/d_0
      for (const want of ['game/a', `game/${h1pre.dName}`, 'files/moderncity_state_v1.dat', 'files/roomofprey6.port.json']) {
        assert.ok(entryNames.includes(want), `${want} rides`);
      }
      await assert.rejects(rop6ArchiveStage(zipU8), (e) => e.key === 'E_NOT_ALLOWED' && e.stringId === 0x3223 && e.message === '세이브 파일에 읽을 수 없는 내용이 있습니다.');
      // A game-only archive (device-legal payload) still stages, with the
      // envelope's payloads byte for byte.
      const legalBytes = (await rop6ArchiveExportSave([
        { path: 'game/a', bytes: Buffer.from(h1pre.a, 'base64') },
        { path: 'game/d_000', bytes: Buffer.from(h1pre.d, 'base64') }, // [P6-C09] a legal device name (a d_-01 name would fail the gate)
      ], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' })).bytes;
      const staged0 = await rop6ArchiveStage(legalBytes);
      assert.deepEqual(Buffer.from(staged0.files.get('game/a')), Buffer.from(h1pre.a, 'base64'), 'staged game/a is the envelope payload');
      assert.deepEqual(Buffer.from(staged0.files.get('game/d_000')), Buffer.from(h1pre.d, 'base64'), 'staged game/d_000 is the envelope payload');
      // The export restarts on OK: ride the page's own reload, then boot 2
      // enters (converging the carry-load server seed) and anchors h1.
      await dcTapResultOk(page);
      await dcEnterConsole(ctx);
      await dcAssertNoHttp(ctx, 'boot2');
      const h1 = await dcSnapshot(page);
      ctx.record({ helper: 'gateReparse', fileCount: entryNames.length - 1, zipBytes: zipBytes.length, h1: h1.hash.slice(0, 12) });
      // BOOT 2 (cont): clear all commits at RESTART and survives a reboot.
      const freshTotals = await dcMenuTotals(page);
      assert.ok(!freshTotals.refusal, `the fresh totals read (${JSON.stringify(freshTotals)})`);
      await dcCmd(page, 'clear all');
      await poll(page, async () => {
        const o = await dcOracle(page);
        return o.rop6Console === 'closed:RESTART' ? { ok: true, value: o } : { ok: false, detail: `console=${o.rop6Console}` };
      }, { timeoutMs: 20000, describe: 'clear all ran the applier' });
      const cleared = await poll(page, async () => {
        const o = await dcOracle(page);
        const t = await dcMenuTotals(page);
        const snap = await dcSnapshot(page);
        const okTotals = t && t.listed === 94 && t.tabs === 6 && t.mains3 === t.mains;
        const okDisk = snap.canon !== h1.canon;
        return okTotals && okDisk
          ? { ok: true, value: { totals: t, snap } }
          : { ok: false, detail: `totals=${JSON.stringify(t)} diskChanged=${okDisk}` };
      }, { timeoutMs: 20000, describe: 'clear all listed every story and committed it to disk' });
      const h2 = cleared.snap;
      assert.notEqual(h2.canon, h1.canon, 'the envelope changed with the clear');
      ctx.record({ helper: 'clearAll', freshTotals, clearedTotals: cleared.totals, h1: h1.hash.slice(0, 12), h2: h2.hash.slice(0, 12) });
      await dcBootToTitle(ctx);
      await dcEnterConsole(ctx);
      await dcAssertNoHttp(ctx, 'boot2b');
      const h2b = await dcSnapshot(page);
      assert.equal(h2b.canon, h2.canon, 'the cleared bytes survived the reboot');
      const totals2b = await dcMenuTotals(page);
      assert.deepEqual({ listed: totals2b.listed, tabs: totals2b.tabs }, { listed: 94, tabs: 6 }, 'the boot reinstalled the cleared save');
      assert.equal(totals2b.mains3, totals2b.mains, 'every main episode cleared (state 3)');
      // BOOT 3: importing the real export fails with the device's own path
      // (real chooser + real tap): a result, never a confirm — no restart.
      const rejected = await withTempDir('rop6dc-', async (tmpDir) => {
        const tmpZip = path.join(tmpDir, fileName);
        fs.writeFileSync(tmpZip, zipBytes);
        const fcPromise = page.waitForEvent('filechooser', { timeout: 30000 });
        await dcCmd(page, 'import save');
        const chooser = await fcPromise;
        await chooser.setFiles(tmpZip);
        return poll(page, async () => {
          const o = await dcOracle(page);
          const dd = o.transferState && o.transferState.dialog;
          return dd && dd.kind === 'result' ? { ok: true, value: dd } : { ok: false, detail: `transfer=${o.rop6Transfer}` };
        }, { timeoutMs: 30000, describe: 'the import rejection showed' });
      });
      assert.equal(rejected.title, '완료하지 못했습니다', 'the device fail title');
      assert.ok(rejected.message.includes('세이브 파일을 열지 못했습니다. 현재 진행은 변경되지 않았습니다.'), 'the device open-fail title rides');
      assert.ok(rejected.message.includes('세이브 파일에 읽을 수 없는 내용이 있습니다.'), 'the device E_NOT_ALLOWED text rides');
      assert.equal(rejected.restartAfter, false, 'no restart on a failed import');
      await dcTapHit(page, 'result-ok');
      const h3 = await dcSnapshot(page);
      assert.equal(h3.canon, h2b.canon, 'the failed import touched nothing on disk');
      const totals3 = await dcMenuTotals(page);
      assert.deepEqual({ listed: totals3.listed, tabs: totals3.tabs }, { listed: 94, tabs: 6 }, 'the totals are untouched');
      const mnt1 = await dcMaintenance(page);
      assert.equal(mnt1, '이전 세이브로 되돌리기: 없음', 'no undo slot: no import ever happened');
      // BOOT 4: undo import with no import is the device title+msg no-op.
      await dcBootToTitle(ctx);
      await dcEnterConsole(ctx);
      await dcAssertNoHttp(ctx, 'boot4');
      await dcCmd(page, 'undo import');
      const undone = await poll(page, async () => {
        const o = await dcOracle(page);
        const dd = o.transferState && o.transferState.dialog;
        return dd && dd.kind === 'result' ? { ok: true, value: dd } : { ok: false, detail: `transfer=${o.rop6Transfer}` };
      }, { timeoutMs: 30000, describe: 'the undo no-op showed' });
      assert.equal(undone.title, '이전 세이브로 되돌리기', 'the device undo title');
      assert.equal(undone.message, '이전 세이브가 없습니다.', 'the device undo no-op message');
      assert.equal(undone.restartAfter, false, 'no restart on a no-op');
      await dcTapHit(page, 'result-ok');
      await poll(page, async () => {
        const o = await dcOracle(page);
        return o.rop6Transfer === 'idle' ? { ok: true, value: o } : { ok: false, detail: `transfer=${o.rop6Transfer}` };
      }, { timeoutMs: 10000, describe: 'the no-op dismissed to idle' });
      const h4 = await dcSnapshot(page);
      assert.equal(h4.canon, h2.canon, 'the envelope is still the cleared state');
      const totals4 = await dcMenuTotals(page);
      assert.deepEqual({ listed: totals4.listed, tabs: totals4.tabs }, { listed: 94, tabs: 6 }, 'every story still cleared');
      assert.equal(totals4.mains3, totals4.mains, 'every main still cleared');
      const fin = await dcOracle(page);
      assert.equal(fin.transferState.fatal, false, 'the fatal overlay never showed');
      assert.equal(fin.transferState.unwiredRst0, 0, 'no RST-only decline went unwired in this flow');
      assert.equal(fin.rop6Transfer, 'idle', 'the transfer surface is idle at the end');
      ctx.record({ case: 'rop6-dc-transfer', file: fileName, bytes: zipBytes.length, h1: h1.hash.slice(0, 12), h2: h2.hash.slice(0, 12) });
      return { file: fileName, bytes: zipBytes.length };
    },
  },
];
