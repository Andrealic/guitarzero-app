import '@fontsource-variable/nunito';
import '@/design/index.css';
// The app's styles and motion, so the mascot and the goal moment look here as they do in the app.
import '@/ui/styles.css';
import '@/ui/motion.css';
import './styleguide.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Styleguide } from './Styleguide';

createRoot(document.getElementById('root')!).render(<StrictMode><Styleguide /></StrictMode>);
