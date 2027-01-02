// Bind the actual Pack1 session adapter when legacy audits extract app functions
// into VM contexts. This module also serves as the child CLI's --import preload.
import vm from 'node:vm';
import { syncBuiltinESMExports } from 'node:module';
import { trackNativeNotebookColor } from '../../src/packs/rop1/domain/native-notebook-color.js';

const createContext = vm.createContext;
function createNotebookContext(sandbox, ...options) {
  if (sandbox && !Object.hasOwn(sandbox, 'trackNativeNotebookColor')) {
    sandbox.trackNativeNotebookColor = trackNativeNotebookColor;
  }
  return createContext.call(this, sandbox, ...options);
}
vm.createContext = createNotebookContext;
syncBuiltinESMExports();

export function restoreNativeNotebookContexts() {
  if (vm.createContext === createNotebookContext) {
    vm.createContext = createContext;
    syncBuiltinESMExports();
  }
}
