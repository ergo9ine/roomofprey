/** P5-DD (rop5-serve): scripts/dev-server.mjs serves every staged pack root
 * (assets, assets2, assets3, assets4, assets5) and speaks HTTP byte ranges,
 * because Chromium media (audio/video) seeking issues ranged requests that
 * bypass page.route interception and land on the real server. Proof is
 * byte-exact: each response is compared against the staged file's own bytes
 * read straight off disk (회색도시 pack-5 mp3s under public/assets5/).
 * Suite by name: `node --test tests/dev-server-range.test.js`.
 * @module tests/dev-server-range
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

let child;
let baseUrl;
let mp3Name;
let mp3Path;
let mp3Bytes;

before(async () => {
  const audioDir = path.join(ASSETS5, 'audio');
  const mp3s = fs.existsSync(audioDir)
    ? fs.readdirSync(audioDir).filter((f) => f.endsWith('.mp3')).sort()
    : [];
  assert.ok(mp3s.length > 0, `a real staged asset is required: run \`node scripts/rop5-stage.mjs\` so public/assets5/audio holds bytes`);
  mp3Name = mp3s[0];
  mp3Path = path.join(audioDir, mp3Name);
  mp3Bytes = fs.readFileSync(mp3Path);
  assert.ok(mp3Bytes.length > 1000, `${mp3Name} is large enough to slice (${mp3Bytes.length})`);
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'dev-server.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const started = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start: ${stderr || 'no stderr'}`)), 5000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('Room of Prey:')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early with code ${code}: ${stderr}`));
    });
  });
  assert.ok(started === undefined);
});

after(() => {
  if (child && child.exitCode === null) child.kill();
});

async function get(range, name = mp3Name) {
  const headers = range === undefined ? {} : { Range: range };
  const res = await fetch(`${baseUrl}/assets5/audio/${name}`, { headers });
  const body = Buffer.from(await res.arrayBuffer());
  return { res, body };
}

test('pack-5 audio maps and serves full bytes with Accept-Ranges', async () => {
  const { res, body } = await get(undefined);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'audio/mpeg');
  assert.equal(res.headers.get('accept-ranges'), 'bytes');
  assert.equal(res.headers.get('content-length'), String(mp3Bytes.length));
  assert.equal(body.length, mp3Bytes.length);
  assert.equal(body.compare(mp3Bytes), 0);
});

test('closed middle range returns 206 with the file-own bytes', async () => {
  const { res, body } = await get('bytes=100-199');
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 100-199/${mp3Bytes.length}`);
  assert.equal(res.headers.get('accept-ranges'), 'bytes');
  assert.equal(res.headers.get('content-length'), '100');
  assert.equal(body.length, 100);
  assert.equal(body.compare(mp3Bytes.subarray(100, 200)), 0);
});

test('open-ended range runs to end of file', async () => {
  const from = mp3Bytes.length - 500;
  const { res, body } = await get(`bytes=${from}-`);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes ${from}-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(body.compare(mp3Bytes.subarray(from)), 0);
});

test('suffix range keeps the last N bytes', async () => {
  const { res, body } = await get('bytes=-300');
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes ${mp3Bytes.length - 300}-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(body.compare(mp3Bytes.subarray(mp3Bytes.length - 300)), 0);
});

test('first-pos past EOF is 416; oversized suffix clamps to the whole file', async () => {
  const { res, body } = await get(`bytes=${mp3Bytes.length * 10}-`);
  assert.equal(res.status, 416, 'an unsatisfiable first-pos gets 416');
  assert.equal(res.headers.get('content-range'), `bytes */${mp3Bytes.length}`);
  assert.equal(body.length, 0);
  const wide = await get(`bytes=-${mp3Bytes.length * 10}`);
  assert.equal(wide.res.status, 206);
  assert.equal(wide.res.headers.get('content-range'), `bytes 0-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(wide.body.compare(mp3Bytes), 0);
});

test('last-pos past EOF clamps; inverted range is 416', async () => {
  const clamped = await get(`bytes=10-${mp3Bytes.length + 9999}`);
  assert.equal(clamped.res.status, 206);
  assert.equal(clamped.res.headers.get('content-range'), `bytes 10-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(clamped.body.compare(mp3Bytes.subarray(10)), 0);
  const inverted = await get('bytes=200-100');
  assert.equal(inverted.res.status, 416);
  assert.equal(inverted.res.headers.get('content-range'), `bytes */${mp3Bytes.length}`);
});

test('unparseable and multi-range headers are ignored with a full 200', async () => {
  for (const bad of ['bytes=abc-def', 'bytes=0-9,20-29', 'items=0-10', 'bytes=-']) {
    const { res, body } = await get(bad);
    assert.equal(res.status, 200, `${bad}: full body answer`);
    assert.equal(res.headers.get('content-length'), String(mp3Bytes.length));
    assert.equal(body.compare(mp3Bytes), 0);
  }
});

test('HEAD with a range answers headers only, no body', async () => {
  const res = await fetch(`${baseUrl}/assets5/audio/${mp3Name}`, { method: 'HEAD', headers: { Range: 'bytes=0-49' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 0-49/${mp3Bytes.length}`);
  assert.equal(res.headers.get('content-length'), '50');
  assert.equal(Buffer.from(await res.arrayBuffer()).length, 0);
});

test('/assets5 JSON maps and unknown pack-5 paths still 404', async () => {
  const res = await fetch(`${baseUrl}/assets5/image-index.json`, { headers: { Range: 'bytes=0-1' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.deepEqual(
    [...Buffer.from(await res.arrayBuffer())],
    [...fs.readFileSync(path.join(ASSETS5, 'image-index.json')).subarray(0, 2)],
    'first two JSON bytes are `{` and `"`',
  );
  const missing = await fetch(`${baseUrl}/assets5/audio/does-not-exist.mp3`);
  assert.equal(missing.status, 404);
  await missing.arrayBuffer();
});
