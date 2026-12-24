import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { cloud } from './cloud';
import { startCloudSync } from './cloudSync';
import './styles.css';
import './theme.css';

if (!import.meta.env.VITE_PREVIEW) registerSW({ immediate: true });
navigator.storage?.persist?.().catch(() => {});
if (!import.meta.env.VITE_PREVIEW) startCloudSync(); // the preview never syncs
(window as unknown as { pplCloud: typeof cloud }).pplCloud = cloud; // handy for support/debugging
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
