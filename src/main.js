import './style.css';
import { Application } from './core/app.js';

function showStartupError(root, error) {
  console.error('FractaLab failed to start.', error);
  if (!root) return;

  const message = document.createElement('p');
  message.className = 'startup-error';
  message.setAttribute('role', 'alert');
  message.textContent = 'FractaLab could not start. Reload the page to try again.';
  root.replaceChildren(message);
}

const root = document.querySelector('#app');
const app = new Application({ root });

try {
  await app.initialize();
  await app.start();
  window.addEventListener('pagehide', () => {
    void app.dispose().catch((error) => console.error('FractaLab cleanup failed.', error));
  }, { once: true });

  if (import.meta.hot) {
    import.meta.hot.dispose(() => app.dispose());
  }
} catch (error) {
  try {
    await app.dispose();
  } catch (cleanupError) {
    console.error('FractaLab cleanup after startup failure failed.', cleanupError);
  }
  showStartupError(root, error);
}
