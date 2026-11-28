import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { adminSetupRedirect } from './lib/authLinkRedirect.js';
import './index.css';

// Admin invite links that landed on the wrong path go to the setup screen first.
const inviteTarget = typeof window !== 'undefined' ? adminSetupRedirect(window.location) : null;
if (inviteTarget) window.history.replaceState(null, '', inviteTarget);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
