import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import App from './App.tsx';
import {ciphersuiteTheme} from './theme.ts';
import './index.css';
import './workspace.css';
import './stitch.css';
import './interface-scale.css';

createRoot(document.getElementById('root')!).render(
  <Theme theme={ciphersuiteTheme} mode="light">
    <App />
  </Theme>
);
