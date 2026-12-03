import { stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTrackedHttpServer, sendStaticFile } from './lib/http-static.mjs';
import { installGracefulShutdown } from './lib/node-resources.mjs';

// Local static preview (the deploy target is GPT Sites, not GitHub Pages; the
// subpath form is kept for base-path QA): serves the static dist/ build from BOTH
// the domain root and the /roomofprey/ project subpath on localhost
// only, so Codex real-browser QA can compare base-path behavior.
// Usage: npm run build && node scripts/preview-pages.mjs [--strict-subpath]
// Then open http://127.0.0.1:4181/roomofprey/ (and http://127.0.0.1:4181/ for root).
const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, process.env.PAGES_DIST_DIR || 'dist');
const port = Number(process.env.PAGES_PORT || process.env.PORT || 4181);
const subpath = '/roomofprey/';
const strictSubpath = process.argv.includes('--strict-subpath') || process.env.PREVIEW_STRICT_SUBPATH === '1';

try {
  const info = await stat(dist);
  if (!info.isDirectory()) throw new Error('not a directory');
} catch {
  console.error('preview-pages: dist/ is missing; run the static build first (node scripts/build.mjs).');
  process.exit(1);
}

const previewServer = createTrackedHttpServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let local;
    if (urlPath === '/roomofprey' || urlPath === '/roomofprey/') local = 'index.html';
    else if (urlPath.startsWith(subpath)) local = urlPath.slice(subpath.length) || 'index.html';
    else if (!strictSubpath && (urlPath === '/' || urlPath === '/index.html')) local = 'index.html';
    else if (!strictSubpath && urlPath.startsWith('/')) local = urlPath.slice(1);
    else { res.writeHead(404); res.end('Not found'); return; }
    if (!local || local.includes('..') || local.includes('\\') || local.includes('\0')) throw new Error('Invalid path');
    const path = resolve(dist, local);
    if (!path.startsWith(dist + sep)) throw new Error('Invalid path');
    await sendStaticFile(req, res, path);
  } catch (error) {
    if (!res.headersSent) {
      res.writeHead(error?.code === 'ENOENT' ? 404 : 400);
      res.end('Resource unavailable');
    }
  }
});
installGracefulShutdown(async () => {
  await previewServer.closeGracefully(5000).catch(() => {
    // Best-effort server shutdown.
  });
});
previewServer.listen(port, '127.0.0.1', () => console.log(`Pages preview (dist${strictSubpath ? ', strict subpath' : ''}): http://127.0.0.1:${previewServer.address().port}/roomofprey/`));
