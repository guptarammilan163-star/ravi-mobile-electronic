import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __deferredPWAInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Capture beforeinstallprompt immediately so early browser events are never missed
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  window.__deferredPWAInstallPrompt = event as BeforeInstallPromptEvent;
});

// Register Service Worker for offline fallback & PWA installability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore SW registration failures in restricted environments
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
