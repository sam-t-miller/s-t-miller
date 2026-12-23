// Shared by the launcher and the installed apps.
export const offlineScopes = ['/french/', '/quiz/'];
const buildId = /^[a-f0-9]{7,64}$/;

export function isBuildId(value) {
  return typeof value === 'string' && buildId.test(value);
}

export async function readDeployment(signal) {
  const response = await fetch(`/version.json?check=${Date.now()}`, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('The deployment version is unavailable');
  const { version, offlineApps } = await response.json();
  if (!isBuildId(version) || !offlineScopes.every(scope => isBuildId(offlineApps?.[scope]))) {
    throw new Error('Invalid deployment metadata');
  }
  return { version, offlineApps };
}

export function monitorDeployment(check) {
  let lastAutomaticCheck = -Infinity;
  let automatic;
  let manual;
  const run = (explicit = false) => check(explicit, AbortSignal.timeout(60_000));
  const automaticCheck = event => {
    if (document.hidden || !navigator.onLine || automatic || manual
      || (!event?.persisted && event?.type !== 'online' && event?.type !== 'controllerchange'
        && performance.now() - lastAutomaticCheck < 60_000)) return;
    lastAutomaticCheck = performance.now();
    automatic = run().catch(error => console.warn('App update unavailable', error))
      .finally(() => { automatic = undefined; });
  };

  for (const event of ['pageshow', 'online']) window.addEventListener(event, automaticCheck);
  document.addEventListener('visibilitychange', automaticCheck);
  // Let the document render before checking.
  navigator.serviceWorker?.addEventListener('controllerchange', automaticCheck);
  queueMicrotask(() => automaticCheck());

  return {
    refresh() {
      manual ??= Promise.resolve(automatic).then(() => run(true)).finally(() => { manual = undefined; });
      return manual;
    },
    stop() {
      for (const event of ['pageshow', 'online']) window.removeEventListener(event, automaticCheck);
      document.removeEventListener('visibilitychange', automaticCheck);
      navigator.serviceWorker?.removeEventListener('controllerchange', automaticCheck);
    },
  };
}

export async function prepareOfflineApp(scope, version, signal, verify = false) {
  const registration = await navigator.serviceWorker?.getRegistration(scope);
  if (!registration || new URL(registration.scope).pathname !== scope) return;
  const previous = registration.active;
  if (!verify && previous?.state === 'activated') {
    // Older offline workers don't answer version messages. Still ask the
    // browser to install the announced release when such a worker is active.
    const activeVersion = await workerMessage(previous, { type: 'offline-version' }, signal, 2500)
      .catch(() => signal.throwIfAborted());
    if (activeVersion === version) {
      return { registration, worker: previous, version, repaired: false, changed: false };
    }
  }

  await registration.update();
  signal.throwIfAborted();
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) throw new Error('The offline app is unavailable: ' + scope);
  await waitForWorker(worker, ['installed', 'activated'], signal);
  if (await workerMessage(worker, { type: 'offline-version' }, signal, 2500) !== version) {
    throw new Error('The offline app is from another build: ' + scope);
  }

  let repaired = false;
  if (verify) {
    const result = await workerMessage(worker, { type: 'verify-offline-version', version }, signal);
    if (!result?.verified) throw new Error('The latest app files are unavailable: ' + scope);
    repaired = result.repaired;
  }
  return { registration, worker, version, repaired, changed: worker !== previous || repaired };
}

export async function activateOfflineApp({ registration, worker, version }, signal) {
  if (worker.state === 'installed') worker.postMessage({ type: 'activate-offline-version', version });
  await waitForWorker(worker, ['activated'], signal);
  if (registration.active !== worker) throw new Error('The offline app was superseded');
}

function waitForWorker(worker, states, signal) {
  return new Promise((resolve, reject) => {
    function settle() {
      if (!signal.aborted && worker.state !== 'redundant' && !states.includes(worker.state)) return;
      worker.removeEventListener('statechange', settle);
      signal.removeEventListener('abort', settle);
      if (signal.aborted || worker.state === 'redundant') {
        reject(signal.reason ?? new Error('Offline update could not install'));
      } else {
        resolve(true);
      }
    }
    worker.addEventListener('statechange', settle);
    signal.addEventListener('abort', settle, { once: true });
    settle();
  });
}

function workerMessage(worker, message, signal, timeoutMs = 0) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const channel = new MessageChannel();
    const timeout = timeoutMs && setTimeout(() => finish(new Error('The offline app did not respond')), timeoutMs);
    function abort() {
      finish(signal.reason);
    }
    function finish(error, result) {
      clearTimeout(timeout);
      channel.port1.close();
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(result);
    }
    channel.port1.onmessage = event => finish(null, event.data);
    signal.addEventListener('abort', abort, { once: true });
    try {
      worker.postMessage(message, [channel.port2]);
    } catch (error) {
      channel.port2.close();
      finish(error);
    }
  });
}
