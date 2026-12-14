import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const registerSw = () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`)
        .catch(() => {
          // Ignore registration failure in restricted environments
        });
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(registerSw, { timeout: 2500 });
    } else {
      globalThis.setTimeout(registerSw, 1500);
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
