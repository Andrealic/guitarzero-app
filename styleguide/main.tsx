import '@fontsource-variable/nunito';
import '@/design/index.css';
// The app's motion, so the mascot moves here as it does in the app.
import '@/ui/motion.css';
import './styleguide.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Styleguide } from './Styleguide';

createRoot(document.getElementById('root')!).render(<StrictMode><Styleguide /></StrictMode>);
