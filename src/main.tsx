import { render } from 'preact';
import { App } from './App';
import './styles.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

render(<App />, document.getElementById('app')!);
