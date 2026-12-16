import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import './ui/styles.css';
import './ui/motion.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
