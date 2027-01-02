// @ts-check
/* Rop2 host ADAPTER — SAVE STORAGE.
 * Facade: implementation split into ./saves/ submodules; the canonical
 * public entrypoint and exported names are preserved verbatim. */
export { npcBankFromContainer, containerFromNpcBank, projectRoP2RunRecord, importRoP2RunRecord } from './saves/projection.js';
export { createRoP2SavesAdapter } from './saves/adapter.js';
