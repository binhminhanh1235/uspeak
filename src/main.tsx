import { render } from 'preact';
import { App } from './App';
import './styles.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocal) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister().catch(() => {}));
      });
    } else {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  });
}

render(<App />, document.getElementById('app')!);
