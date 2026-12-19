/// <reference types="vite/client" />
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './i18n';
import { AuthProvider } from './lib/auth';
import './styles.css';

// In development a service worker left over from an earlier production build keeps serving old files,
// so edits do not show. Remove it and its caches; production builds are not affected.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((list) => {
    if (list.length === 0) return;
    void Promise.all(list.map((r) => r.unregister())).then(() => caches.keys()).then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => window.location.reload());
  });
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root not found');
}

createRoot(container).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider><App /></AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
