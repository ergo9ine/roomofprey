/** Prepare the independent save service without changing the game build. */
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, '.analysis', 'cloud-save-service');
for (const relative of ['server/save-worker.js', 'server/save-api.js', 'src/storage/cloud-saves.js', 'src/storage/rop1-storage.js', 'src/storage/rop1-worker-ready.js', 'src/ui/account.js']) {
  const result = spawnSync(process.execPath, ['--check', join(root, relative)], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Syntax check failed: ${relative}`);
}
await mkdir(output, { recursive: true });
await cp(join(root, 'server'), join(output, 'server'), { recursive: true });
await mkdir(join(output, 'src', 'storage'), { recursive: true });
await cp(join(root, 'src', 'storage', 'cloud-saves.js'), join(output, 'src', 'storage', 'cloud-saves.js'));
await writeFile(join(output, 'package.json'), JSON.stringify({ type: 'module', private: true }, null, 2) + '\n');
const migration = await readFile(join(output, 'server', 'migrations', '0000_cloud_saves.sql'), 'utf8');
if (!migration.includes('CREATE TABLE save_accounts') || !migration.includes('CREATE TABLE save_entries')) {
  throw new Error('Save service schema is missing');
}
const { default: worker } = await import(pathToFileURL(join(output, 'server', 'save-worker.js')));
const response = await worker.fetch(new Request('https://save.example/api/session'), {});
if (response.status !== 200 || (await response.json()).user !== null) {
  throw new Error('Prepared save Worker does not serve anonymous session information');
}
console.log(`Standalone save service prepared: ${output}`);
console.log('This command prepares only the save API; the ROP1 host connection is part of the separate game build.');
