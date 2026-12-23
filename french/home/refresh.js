import { activateOfflineApp, isBuildId, monitorDeployment, offlineScopes, prepareOfflineApp, readDeployment } from './deployment-update.js';

const button = document.querySelector('.refresh-button');
const status = document.querySelector('.refresh-status');
const currentVersion = document.documentElement.dataset.deployment;

if (isBuildId(currentVersion)) {
  const currentURL = new URL(window.location.href);
  if (currentURL.searchParams.get('v') === currentVersion) {
    status.textContent = 'Updated';
    currentURL.searchParams.delete('v');
    currentURL.searchParams.delete('retry');
    history.replaceState(history.state, '', currentURL);
  }

  const monitor = monitorDeployment(check);
  button.hidden = false;
  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    if (!navigator.onLine) {
      status.textContent = 'You’re offline';
      return;
    }

    button.setAttribute('aria-disabled', 'true');
    status.textContent = 'Checking for updates…';
    try {
      await monitor.refresh();
    } catch (error) {
      console.warn('App refresh failed', error);
      status.textContent = navigator.onLine ? 'Couldn’t refresh. Try again.' : 'You’re offline';
    } finally {
      button.removeAttribute('aria-disabled');
    }
  });
}

async function check(manual, signal) {
  const { version, offlineApps } = await readDeployment(signal);
  const home = new URL('/', window.location.href);
  home.searchParams.set('v', version);
  const needsNavigation = version !== currentVersion;
  // A failed versioned navigation must not result in an automatic reload loop.
  if (needsNavigation && new URL(location.href).searchParams.get('v') === version) {
    if (!manual) return;
    home.searchParams.set('retry', Date.now().toString());
  }

  if (manual) status.textContent = 'Checking app files…';
  const [apps] = await Promise.all([
    Promise.all(offlineScopes.map(scope => prepareOfflineApp(scope, offlineApps[scope], signal, manual))),
    needsNavigation ? verifyHomepage(home, version, signal) : Promise.resolve(),
  ]);
  if (manual && apps.some(app => app?.changed)) status.textContent = 'Applying update…';
  await Promise.all(apps.filter(Boolean).map(app => activateOfflineApp(app, signal)));
  signal.throwIfAborted();

  if (needsNavigation) {
    location.replace(home);
  } else if (manual || apps.some(app => app?.changed)) {
    status.textContent = apps.some(app => app?.changed) ? 'Updated' : 'Up to date';
  }
}

async function verifyHomepage(url, version, signal) {
  // Refresh the canonical HTTP cache used by the permanent Home Screen URL.
  await fetch(url.pathname, { cache: 'reload', signal });
  const response = await fetch(url, { cache: 'reload', signal });
  if (!response.ok || !(await response.text()).includes(`data-deployment="${version}"`)) {
    throw new Error('The latest Apps page is unavailable');
  }
}
