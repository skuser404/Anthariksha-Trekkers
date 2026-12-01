import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { adminSetupRedirect } from './lib/authLinkRedirect.js';
import { bootstrapThemeFromCache } from './lib/theme.js';
import './index.css';

// Admin invite links that landed on the wrong path go to the setup screen first.
const inviteTarget = typeof window !== 'undefined' ? adminSetupRedirect(window.location) : null;
if (inviteTarget) window.history.replaceState(null, '', inviteTarget);

// Public pages: apply the last known site theme before the first paint so a
// festival theme does not flash Forest Standard. The admin panel (ADMIN_PATHS
// in App.jsx) keeps its own colours and is skipped.
if (typeof window !== 'undefined' && !/^\/(antariksha-control-panel|control-room)/.test(window.location.pathname)) {
  bootstrapThemeFromCache();
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
