import '@fontsource-variable/nunito';
import './design/index.css';
import './ui/styles.css';
import './ui/motion.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startSync } from './account/sync';

startSync();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
