import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { adminSetupRedirect } from './lib/authLinkRedirect.js';
import { bootstrapThemeFromCache } from './lib/theme.js';
import './index.css';

// Admin invite links that landed on the wrong path go to the setup screen first.
const inviteTarget = typeof window !== 'undefined' ? adminSetupRedirect(window.location) : null;
if (inviteTarget) window.history.replaceState(null, '', inviteTarget);

// Apply public-site light theme class synchronously before first React paint
// so public routes never flash the dark legacy body background.
if (typeof window !== 'undefined') {
  const isPortal = /^\/(antariksha-control-panel|control-room|trek-lead|lead-portal)/.test(window.location.pathname);
  document.body.classList.toggle('public-site', !isPortal);
  if (!/^\/(antariksha-control-panel|control-room)/.test(window.location.pathname)) {
    bootstrapThemeFromCache();
  }
}

// Recover gracefully from post-deploy chunk-skew preload errors (max 1 reload per session)
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    const key = 'anth.preload_reload_attempted';
    try {
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        event.preventDefault();
        window.location.reload();
      }
    } catch { /* ignore storage errors */ }
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
