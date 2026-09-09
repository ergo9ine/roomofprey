import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocalSaveService } from '../server/local-save-service.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT || 4180);
const localSaveService = await createLocalSaveService();
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };

// P5-DD: HTTP byte-range support. Chromium's <audio>/<video> issue `Range:`
// requests (and re-verify with suffix/last ranges when seeking); a plain 200
// full-body answer to a ranged request makes the media element abort. So
// honour a single "bytes" range with 206 + Content-Range, answer an
// unsatisfiable one with 416 + `Content-Range: bytes */size`, and — per
// RFC 9110 — ignore unparseable or multi-range headers (full 200 body).
// Returns null (ignore), {from,to} (serve 206), or {unsat:true} (serve 416).
function parseRange(value, size) {
  if (typeof value !== 'string') return null;
  const spec = value.trim();
  if (!spec.startsWith('bytes=')) return null;
  const list = spec.slice('bytes='.length).split(',');
  if (list.length !== 1) return null;
  const dash = list[0].indexOf('-');
  if (dash < 0) return null;
  const first = list[0].slice(0, dash).trim();
  const last = list[0].slice(dash + 1).trim();
  if (first === '' && last === '') return null;
  if (size === 0) return { unsat: true };
  if (first === '') {
    const n = Number(last);
    if (!Number.isInteger(n) || n <= 0) return null;
    return { from: Math.max(0, size - n), to: size - 1 };
  }
  if (!/^\d+$/.test(first)) return null;
  const from = Number(first);
  if (from >= size) return { unsat: true };
  let to = size - 1;
  if (last !== '') {
    if (!/^\d+$/.test(last)) return null;
    const end = Number(last);
    if (end < from) return { unsat: true };
    to = Math.min(end, size - 1);
  }
  return { from, to };
}

const devServer = createServer(async (req, res) => {
  try {
    if (await localSaveService.handleRequest(req, res)) return;
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let local;
    if (urlPath === '/') local = 'public/index.html';
    else if (urlPath === '/styles.css') local = 'public/styles.css';
    else if (urlPath === '/manifest.webmanifest') local = 'public/manifest.webmanifest';
    else if (urlPath.startsWith('/icons/') && urlPath.endsWith('.png')) local = `public${urlPath}`;
    else if (urlPath.startsWith('/assets/')) local = `public${urlPath}`;
    else if (urlPath.startsWith('/assets2/')) local = `public${urlPath}`;
    // P5-I (H-boot-2): pack-5 staged bytes ride the same static shape as the
    // older packs, so the browser fetches real bytes (never a masked 404).
    else if (urlPath.startsWith('/assets3/')) local = `public${urlPath}`;
    else if (urlPath.startsWith('/assets4/')) local = `public${urlPath}`;
    else if (urlPath.startsWith('/assets5/')) local = `public${urlPath}`;
    // [p6-M] pack 6 rides the same static + ranged shape as the older packs
    // (dev-server already learned /assets3, /assets4 and ranged requests for
    // pack 5); extend it the same way so ?game=6 fetches real staged bytes.
    else if (urlPath.startsWith('/assets6/')) local = `public${urlPath}`;
    else if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) local = urlPath.slice(1);
    else { res.writeHead(404); res.end('Not found'); return; }
    if (local.includes('..') || local.includes('\\') || local.includes('\0')) throw new Error('Invalid path');
    const path = resolve(root, local);
    if (!path.startsWith(resolve(root) + sep)) throw new Error('Invalid path');
    const info = await stat(path);
    if (!info.isFile()) throw new Error('Not a file');
    const data = await readFile(path);
    const headers = { 'Content-Type': mime[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' };
    const range = parseRange(req.headers.range, data.length);
    if (range && range.unsat) {
      res.writeHead(416, { ...headers, 'Content-Length': 0, 'Content-Range': `bytes */${data.length}` });
      res.end();
      return;
    }
    if (range) {
      const slice = data.subarray(range.from, range.to + 1);
      res.writeHead(206, { ...headers, 'Content-Length': slice.length, 'Content-Range': `bytes ${range.from}-${range.to}/${data.length}` });
      res.end(req.method === 'HEAD' ? undefined : slice);
      return;
    }
    res.writeHead(200, { ...headers, 'Content-Length': data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 400);
    res.end('Resource unavailable');
  }
});
devServer.on('close', () => localSaveService.close());
devServer.listen(port, '127.0.0.1', () => console.log(`Room of Prey: http://127.0.0.1:${devServer.address().port}`));
