import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

export const appSource = readFileSync(new URL('../../src/app.js', import.meta.url), 'utf8');
const declarations = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node)
  .filter(node => node?.type === 'FunctionDeclaration');
export function hostFunctions(names) {
  return names.map(name => {
    const node = declarations.find(node => node.id?.name === name);
    if (!node) throw new Error(`Missing host function: ${name}`);
    return appSource.slice(node.start, node.end);
  }).join('\n');
}
export function hostContext(names, bindings) {
  const context = vm.createContext(bindings);
  vm.runInContext(hostFunctions(names), context);
  return context;
}
export async function settle() {
  for (let i = 0; i < 24; i++) await Promise.resolve();
}
