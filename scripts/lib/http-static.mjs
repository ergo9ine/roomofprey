// @ts-check
/** Canonical streaming static HTTP file server primitives (MIME, RFC 9110 Range,
 *  zero-read HEAD, bounded createReadStream 200/206, and tracked graceful shutdown). */
import { createServer } from 'node:http';
import { createReadStream as fsCreateReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { trackServerSockets, closeServerBounded } from './node-resources.mjs';

export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
});

export function mimeTypeFor(filePath) {
  return MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
}

/** RFC 9110 single-range parser:
 *  - returns `null` (ignore header -> full 200) for missing, unparseable, or multi-range headers
 *  - returns `{ unsat: true }` (serve 416 + `Content-Range: bytes *\/size`) when unsatisfiable
 *  - returns `{ from, to }` (serve 206 + `Content-Range: bytes from-to/size`) for a valid single range. */
export function parseRange(value, size) {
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

/**
 * Stream `filePath` to `res` with RFC 9110 single-range 200/206/416 and zero-body-read HEAD.
 * Never buffers the whole file in memory (`fs.createReadStream(filePath, { start, end })`).
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} filePath
 * @param {{
 *   statInfo?: import('node:fs').Stats,
 *   headers?: import('node:http').OutgoingHttpHeaders,
 *   createReadStream?: typeof fsCreateReadStream,
 * }} [opts]
 * @returns {Promise<void>}
 */
export async function sendStaticFile(req, res, filePath, opts = {}) {
  const info = opts.statInfo ?? await stat(filePath);
  if (!info.isFile()) {
    /** @type {Error & { code?: string }} */
    const err = new Error('Not a file');
    err.code = 'ENOENT';
    throw err;
  }
  const size = info.size;
  const headers = {
    'Content-Type': mimeTypeFor(filePath),
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
    ...(opts.headers ?? {}),
  };
  const range = parseRange(req.headers.range, size);
  if (range && range.unsat) {
    res.writeHead(416, { ...headers, 'Content-Length': 0, 'Content-Range': `bytes */${size}` });
    res.end();
    return;
  }
  const status = range ? 206 : 200;
  const length = range ? range.to - range.from + 1 : size;
  const responseHeaders = range
    ? { ...headers, 'Content-Length': length, 'Content-Range': `bytes ${range.from}-${range.to}/${size}` }
    : { ...headers, 'Content-Length': length };

  if (req.method === 'HEAD' || length === 0) {
    res.writeHead(status, responseHeaders);
    res.end();
    return;
  }

  const openStream = opts.createReadStream ?? fsCreateReadStream;
  const streamOpts = range ? { start: range.from, end: range.to } : undefined;
  const stream = streamOpts ? openStream(filePath, streamOpts) : openStream(filePath);

  await new Promise((resolve, reject) => {
    let settled = false;
    const done = (err) => {
      if (settled) return;
      settled = true;
      res.off('close', onResClose);
      res.off('finish', onResFinish);
      res.off('error', onResError);
      if (err) reject(err);
      else resolve();
    };
    const onResClose = () => {
      if (!stream.destroyed) stream.destroy();
      done();
    };
    const onResFinish = () => done();
    const onResError = () => {
      if (!stream.destroyed) stream.destroy();
      done();
    };
    res.once('close', onResClose);
    res.once('finish', onResFinish);
    res.once('error', onResError);

    stream.once('error', (err) => {
      if (!res.headersSent) {
        done(err);
      } else {
        res.destroy(err);
        done();
      }
    });
    stream.once('open', () => {
      if (res.destroyed || res.writableEnded) {
        stream.destroy();
        done();
        return;
      }
      res.writeHead(status, responseHeaders);
      stream.pipe(res);
    });
    // Support in-memory/mock streams in tests that do not emit 'open'.
    if (typeof stream.fd === 'undefined' && typeof stream.path === 'undefined') {
      res.writeHead(status, responseHeaders);
      stream.pipe(res);
    }
  });
}

/**
 * Create an HTTP server with immediate active-socket tracking and a bounded `closeGracefully()` helper.
 * @typedef {import('node:http').Server & {
 *   trackedSockets?: Set<import('node:http').NetSocket>,
 *   closeGracefully?: (timeoutMs?: number) => Promise<void>,
 * }} TrackedHttpServer
 * @param {import('node:http').RequestListener} handler
 * @returns {TrackedHttpServer}
 */
export function createTrackedHttpServer(handler) {
  /** @type {TrackedHttpServer} */
  const server = createServer(handler);
  const tracker = trackServerSockets(server);
  server.trackedSockets = tracker.sockets;
  server.closeGracefully = (timeoutMs = 5000) => closeServerBounded(server, timeoutMs);
  return server;
}
