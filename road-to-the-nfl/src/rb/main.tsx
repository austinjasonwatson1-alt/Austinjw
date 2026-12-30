import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/oswald/latin-400.css';
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '../styles/index.css';
import '../styles/rb.css';
import { applyPageSettings, readSettings } from '../career/story';
import { preload3D } from '../kick/scene3dLoader';
import { RbApp } from './RbApp';

applyPageSettings();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RbApp />
  </StrictMode>,
);
if (readSettings().graphics !== 'classic') window.setTimeout(() => void preload3D().catch(() => {}), 500);
