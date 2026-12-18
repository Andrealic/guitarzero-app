import '@fontsource-variable/nunito';
import './design/index.css';
import './ui/styles.css';
import './ui/motion.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startCoachConsent } from './account/coach';
import { startSharing } from './account/share';
import { startSync } from './account/sync';
import { startAnalytics } from './analytics';

startSync();
startSharing();
startCoachConsent();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
void startAnalytics();
