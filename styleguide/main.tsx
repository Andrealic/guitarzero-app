import '@fontsource-variable/nunito';
import '@/design/index.css';
import './styleguide.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Styleguide } from './Styleguide';

createRoot(document.getElementById('root')!).render(<StrictMode><Styleguide /></StrictMode>);
