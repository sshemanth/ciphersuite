import {defineTheme} from '@astryxdesign/core/theme';
import {defaultThemeSlug, themes} from './astryx-themes';

const baseTheme = themes[defaultThemeSlug];

/**
 * Industrial B2B: steel/cool neutrals, amber safety accent, tighter radius,
 * technical type. Extends the installed Stone theme rather than forking it.
 */
export const ciphersuiteTheme = defineTheme({
  extends: baseTheme,
  name: 'ciphersuite-industrial',
  color: {
    accent: '#B45309',
    neutralStyle: 'cool',
    contrast: 'high',
  },
  typography: {
    scale: {base: 15, ratio: 1.2},
    body: {
      family: 'IBM Plex Sans',
      fallbacks: '"Helvetica Neue", Arial, system-ui, sans-serif',
    },
    heading: {
      family: 'Barlow Semi Condensed',
      fallbacks: '"IBM Plex Sans", system-ui, sans-serif',
      weight: 'semibold',
      weights: {1: 'bold', 2: 'bold', 3: 'semibold'},
    },
    code: {
      family: 'IBM Plex Mono',
      fallbacks: '"SF Mono", ui-monospace, monospace',
    },
  },
  radius: {base: 3, multiplier: 0.75},
  tokens: {
    '--color-accent': ['#B45309', '#F59E0B'],
    '--color-on-accent': ['#FFFFFF', '#111827'],
    '--color-background-body': ['#F2F4F7', '#0B1220'],
    '--color-background-surface': ['#FFFFFF', '#111827'],
    '--color-background-card': ['#FFFFFF', '#161D29'],
    '--color-background-popover': ['#FFFFFF', '#1B2432'],
    '--color-background-muted': ['#0B12200D', '#FFFFFF0F'],
    '--color-neutral': ['#0B122014', '#FFFFFF1A'],
    '--color-text-primary': ['#0B1220', '#E5E7EB'],
    '--color-text-secondary': ['#475467', '#AEB7C2'],
    '--color-border': ['#D9DEE5', '#2B3543'],
    '--color-border-emphasized': ['#C2C9D2', '#3A4657'],
  },
  motion: {tempo: 0.85, character: 'crisp'},
  components: {
    button: {
      base: {
        borderRadius: 'var(--radius-element)',
        fontWeight: 'var(--font-weight-semibold)',
      },
    },
    card: {
      base: {
        borderRadius: 'var(--radius-container)',
      },
    },
  },
});
