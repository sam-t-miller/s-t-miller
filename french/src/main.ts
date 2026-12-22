import { mount } from 'svelte';
import App from './App.svelte';
import './style.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }).catch((error: unknown) => {
      console.warn('Service worker registration failed', error);
    });
  });
}
import { logger } from './shared/logger';

logger.info('app', 'started');

const target = document.getElementById('app');

if (target) {
  mount(App, { target });
} else {
  logger.error('app', 'mount-target-missing');
}
