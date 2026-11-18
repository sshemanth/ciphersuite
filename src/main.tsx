import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import App from './App.tsx';
import {ciphersuiteTheme} from './theme.ts';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import '@fontsource/barlow-semi-condensed/800.css';
import './index.css';
import './workspace.css';
import './stitch.css';
import './interface-scale.css';

createRoot(document.getElementById('root')!).render(
  <Theme theme={ciphersuiteTheme} mode="light">
    <App />
  </Theme>
);
