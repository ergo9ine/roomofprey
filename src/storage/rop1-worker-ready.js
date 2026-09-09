function bounded(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('저장용 서비스 워커를 확인하지 못했습니다. 새로고침해 주세요.')), ms);
  })]).finally(() => clearTimeout(timer));
}

async function accountRequestsAreSafe(controller, MessageChannelClass) {
  if (!controller || typeof MessageChannelClass !== 'function') return false;
  const channel = new MessageChannelClass();
  try {
    return await bounded(new Promise(resolve => {
      channel.port1.onmessage = event => resolve(event.data?.accountApiSafe === true);
      controller.postMessage('rop-account-api-safe', [channel.port2]);
    }), 500);
  } catch { return false; }
  finally { channel.port1.close(); channel.port2.close(); }
}

/** An older cache-first worker must never see account API responses. */
export async function ensureRoP1WorkerReady(win = globalThis.window) {
  const service = win?.navigator?.serviceWorker;
  if (!service?.controller) return;
  const Channel = win.MessageChannel ?? globalThis.MessageChannel;
  if (await accountRequestsAreSafe(service.controller, Channel)) return;
  let onChange;
  const changed = new Promise(resolve => {
    onChange = resolve;
    service.addEventListener('controllerchange', onChange);
  });
  try {
    const registration = await bounded(service.getRegistration(), 5000);
    if (!registration) throw new Error('저장용 서비스 워커 등록을 찾지 못했습니다.');
    await bounded(registration.update(), 5000);
    if (!(await accountRequestsAreSafe(service.controller, Channel))) {
      await bounded(changed, 5000);
      if (!(await accountRequestsAreSafe(service.controller, Channel))) {
        throw new Error('이전 서비스 워커가 남아 있어 계정 저장을 중지했습니다. 새로고침해 주세요.');
      }
    }
  } finally { service.removeEventListener('controllerchange', onChange); }
}
