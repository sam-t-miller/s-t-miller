const button = document.querySelector('.refresh-button');
const status = document.querySelector('.refresh-status');
const currentVersion = document.documentElement.dataset.deployment;
const buildId = /^[a-f0-9]{7,64}$/;
const offlineScopes = ['/french/', '/quiz/'];

if (buildId.test(currentVersion ?? '')) {
  const url = new URL(window.location.href);
  if (url.searchParams.get('v') === currentVersion) {
    status.textContent = 'Updated';
    url.searchParams.delete('v');
    history.replaceState(history.state, '', url);
  }
  button.hidden = false;
  button.addEventListener('click', refresh);
}

async function refresh() {
  if (button.getAttribute('aria-disabled') === 'true') return;
  if (!navigator.onLine) {
    status.textContent = 'You’re offline';
    return;
  }

  button.setAttribute('aria-disabled', 'true');
  status.textContent = 'Checking for updates…';
  try {
    const signal = AbortSignal.timeout(60_000);
    const manifestResponse = await fetch(`/version.json?check=${Date.now()}`, { cache: 'no-store', signal });
    if (!manifestResponse.ok) throw new Error('The deployment version is unavailable');
    const { version, offlineApps } = await manifestResponse.json();
    if (!buildId.test(version ?? '') || !offlineScopes.every(scope => buildId.test(offlineApps?.[scope] ?? ''))) {
      throw new Error('Invalid deployment metadata');
    }

    const home = new URL('/', window.location.href);
    home.searchParams.set('v', version);
    const preparingHome = version === currentVersion ? Promise.resolve() : verifyHomepage(home, version, signal);
    const [apps] = await Promise.all([
      Promise.all(offlineScopes.map(scope => prepareOfflineApp(scope, offlineApps[scope], signal))),
      preparingHome,
    ]);

    const waiting = apps.filter(app => app?.worker.state === 'installed');
    if (waiting.length > 0) {
      status.textContent = 'Applying update…';
      await Promise.all(waiting.map(({ worker, version }) => {
        worker.postMessage({ type: 'activate-offline-version', version });
        return waitForWorker(worker, ['activated'], signal);
      }));
    }

    signal.throwIfAborted();
    if (version !== currentVersion) {
      window.location.replace(home);
      return;
    }
    status.textContent = apps.some(app => app?.changed) ? 'Updated' : 'Up to date';
  } catch (error) {
    console.warn('App refresh failed', error);
    status.textContent = navigator.onLine ? 'Couldn’t refresh. Try again.' : 'You’re offline';
  } finally {
    button.removeAttribute('aria-disabled');
  }
}

async function verifyHomepage(url, version, signal) {
  const stamp = `data-deployment="${version}"`;
  // Also replace the HTTP cache entry used by the permanent Home Screen URL.
  const canonical = await fetch(url.pathname, { cache: 'reload', signal });
  if (canonical.ok && (await canonical.text()).includes(stamp)) return;
  const versioned = await fetch(url, { cache: 'reload', signal });
  if (!versioned.ok || !(await versioned.text()).includes(stamp)) {
    throw new Error('The latest Apps page is unavailable');
  }
}

async function prepareOfflineApp(scope, version, signal) {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration(scope);
  // Only update apps already saved in this browser.
  if (!registration || new URL(registration.scope).pathname !== scope) return;

  const previous = registration.active;
  await registration.update();
  signal.throwIfAborted();
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) throw new Error('The offline app is unavailable: ' + scope);

  await waitForWorker(worker, ['installed', 'activated'], signal);
  if (await readWorkerVersion(worker, signal) !== version) {
    throw new Error('The offline app is from another build: ' + scope);
  }
  return { worker, version, changed: worker !== previous };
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
        resolve();
      }
    }
    worker.addEventListener('statechange', settle);
    signal.addEventListener('abort', settle, { once: true });
    settle();
  });
}

function readWorkerVersion(worker, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const channel = new MessageChannel();
    const timeout = setTimeout(() => finish(new Error('The offline app did not confirm its version')), 2500);
    function abort() {
      finish(signal.reason);
    }
    function finish(error, version) {
      clearTimeout(timeout);
      channel.port1.close();
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(version);
    }
    channel.port1.onmessage = event => finish(null, event.data);
    signal.addEventListener('abort', abort, { once: true });
    try {
      worker.postMessage({ type: 'offline-version' }, [channel.port2]);
    } catch (error) {
      finish(error);
    }
  });
}
