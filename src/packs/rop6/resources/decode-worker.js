/**
 * [p6-PH2] PH-05: the pack-6 decode Worker (module worker). It only wraps
 * `createRoP6DecodeCore` (./decode-core.js): the same engine-pinned readers
 * the main thread used to run, now off the main thread. Started by
 * `createRoP6DecodeClient` (./decode-client.js); announces itself with
 * {id: 0, ok: true, ready: true, protocol} once its imports evaluated, so a
 * worker that cannot load (no module workers, a failed import) is detected
 * by its `error` event before any request was handed to it.
 */
import { createRoP6DecodeCore, ROP6_DECODE_PROTOCOL } from './decode-core.js';

const core = createRoP6DecodeCore();
const scope = globalThis;
scope.onmessage = (event) => {
  const { message, transfer } = core.handle(event.data);
  scope.postMessage(message, transfer);
};
scope.postMessage({ id: 0, ok: true, ready: true, protocol: ROP6_DECODE_PROTOCOL });
