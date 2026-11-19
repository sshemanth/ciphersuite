import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import App from './App.tsx';
import {dealxTheme} from './theme.ts';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './index.css';
import './workspace.css';
import './stitch.css';
import './interface-scale.css';

createRoot(document.getElementById('root')!).render(
  <Theme theme={dealxTheme} mode="light">
    <App />
  </Theme>
);
