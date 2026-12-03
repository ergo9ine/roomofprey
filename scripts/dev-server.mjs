import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocalSaveService } from '../server/local-save-service.js';
import { createTrackedHttpServer, sendStaticFile } from './lib/http-static.mjs';
import { installGracefulShutdown } from './lib/node-resources.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT || 4180);
const localSaveService = await createLocalSaveService();

const devServer = createTrackedHttpServer(async (req, res) => {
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
    await sendStaticFile(req, res, path);
  } catch (error) {
    if (!res.headersSent) {
      res.writeHead(error?.code === 'ENOENT' ? 404 : 400);
      res.end('Resource unavailable');
    }
  }
});
devServer.on('close', () => localSaveService.close());
installGracefulShutdown(async () => {
  await devServer.closeGracefully(5000).catch(() => {
    // Best-effort server shutdown.
  });
  localSaveService.close();
});
devServer.listen(port, '127.0.0.1', () => console.log(`Room of Prey: http://127.0.0.1:${devServer.address().port}`));
