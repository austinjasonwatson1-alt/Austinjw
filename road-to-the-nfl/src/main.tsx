import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// Fonts ship with the game so it works offline.
import '@fontsource/oswald/latin-400.css';
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import './styles/index.css';
import { applyPageSettings, readSettings } from './career/story';
import { preload3D } from './kick/scene3dLoader';
import { registerOffline } from './offline';

applyPageSettings();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Fetch the 3D scene in the background once the menu is up.
if (readSettings().graphics !== 'classic') window.setTimeout(() => void preload3D().catch(() => {}), 800);
registerOffline();
