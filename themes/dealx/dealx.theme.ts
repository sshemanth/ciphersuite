// The dealx theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in dealx.settings.json and the generated dealx.settings.ts;
// change them with `astryx experimental theme editor set dealx ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {dealxSettings} from './dealx.settings';

export const dealxTheme = defineTheme({
  extends: dealxSettings,
  name: 'dealx',
  tokens: {
    '--color-accent': ['#0B5CAB', '#6EAEFC'],
    '--color-on-accent': ['#FFFFFF', '#0B1F3A'],
    '--color-text-accent': ['#0B5CAB', '#9FCAFF'],
    '--color-icon-accent': ['#0B5CAB', '#9FCAFF'],
    '--color-accent-muted': ['#EAF4FB', '#004689'],
    '--color-background-body': ['#F5F7FA', '#0A1628'],
    '--color-background-surface': ['#FFFFFF', '#0F1F38'],
    '--color-background-card': ['#FFFFFF', '#132542'],
    '--color-background-popover': ['#FFFFFF', '#182D4F'],
    '--color-background-muted': ['#EAF4FB', '#132542'],
    '--color-background-inverted': ['#0A2857', '#FFFFFF'],
    '--color-text-primary': ['#0B1F3A', '#F1F5F9'],
    '--color-text-secondary': ['#5B6B82', '#AFC0D6'],
    '--color-icon-primary': ['#0B1F3A', '#F1F5F9'],
    '--color-icon-secondary': ['#5B6B82', '#AFC0D6'],
    '--color-border': ['#DDE4ED', '#273B59'],
    '--color-border-emphasized': ['#C3D2E4', '#3C5478'],
    '--color-neutral': ['rgba(10, 40, 87, 0.05)', 'rgba(255, 255, 255, 0.12)'],
    '--color-overlay-hover': ['rgba(10, 40, 87, 0.04)', 'rgba(255, 255, 255, 0.06)'],
    '--color-overlay-pressed': ['rgba(10, 40, 87, 0.09)', 'rgba(255, 255, 255, 0.14)'],
    '--color-success': ['#0F766E', '#2DD4BF'],
    '--color-on-success': ['#FFFFFF', '#042F2E'],
    '--color-text-success': ['#0F766E', '#5EEAD4'],
    '--color-icon-success': ['#0F766E', '#5EEAD4'],
    '--color-border-success': ['#0F766E', '#2DD4BF'],
    '--color-success-muted': ['#E6F4F1', '#0F3D39'],
    '--color-on-success-muted': ['#0F766E', '#99F6E4'],
    '--color-warning': ['#B45309', '#F59E0B'],
    '--color-on-warning': ['#FFFFFF', '#1F1607'],
    '--color-text-warning': ['#B45309', '#FCD34D'],
    '--color-icon-warning': ['#B45309', '#FCD34D'],
    '--color-border-warning': ['#B45309', '#F59E0B'],
    '--color-warning-muted': ['#FEF3E2', '#452408'],
    '--color-on-warning-muted': ['#92400E', '#FDE68A'],
    '--color-info': ['#14B8E6', '#38BDF8'],
    '--color-on-info': ['#0A2857', '#0A2857'],
    '--color-text-info': ['#0B5CAB', '#7DD3FC'],
    '--color-icon-info': ['#0B5CAB', '#7DD3FC'],
    '--color-border-info': ['#14B8E6', '#38BDF8'],
    '--color-info-muted': ['#EAF4FB', '#0F3554'],
    '--color-on-info-muted': ['#0A2857', '#BAE6FD'],
    '--color-background-blue': ['#EAF4FB', '#122E52'],
    '--color-border-blue': ['#0B5CAB', '#6EAEFC'],
    '--color-text-blue': ['#0A2857', '#BAE6FD'],
    '--color-icon-blue': ['#0B5CAB', '#7DD3FC'],
    '--color-background-cyan': ['#EAF4FB', '#10334A'],
    '--color-border-cyan': ['#14B8E6', '#38BDF8'],
    '--color-text-cyan': ['#0A2857', '#A5F3FC'],
    '--color-icon-cyan': ['#0B5CAB', '#38BDF8'],
    '--color-background-teal': ['#E6F4F1', '#0F3D39'],
    '--color-border-teal': ['#0F766E', '#2DD4BF'],
    '--color-text-teal': ['#0F766E', '#99F6E4'],
    '--color-icon-teal': ['#0F766E', '#5EEAD4'],
    '--color-background-orange': ['#FEF3E2', '#452408'],
    '--color-border-orange': ['#B45309', '#F59E0B'],
    '--color-text-orange': ['#92400E', '#FDE68A'],
    '--color-icon-orange': ['#B45309', '#FBBF24'],
    '--radius-inner': '6px',
    '--radius-element': '10px',
    '--radius-container': '16px',
    '--text-heading-1-weight': '800',
    '--shadow-low': '0 1px 2px rgba(10, 40, 87, 0.05), 0 6px 18px rgba(10, 40, 87, 0.06)',
    '--shadow-med': '0 2px 6px rgba(10, 40, 87, 0.06), 0 14px 36px rgba(10, 40, 87, 0.10)',
  },
  components: {
    button: {
      base: {
        borderRadius: 'var(--radius-element)',
        fontWeight: '600',
      },
      'variant:secondary': {
        backgroundColor: '#FFFFFF',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#DDE4ED',
        color: '#0B1F3A',
      },
    },
    card: {
      base: {
        borderRadius: 'var(--radius-container)',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'var(--color-border)',
        boxShadow: 'var(--shadow-low)',
        backgroundColor: 'var(--color-background-card)',
      },
      'variant:featured': {
        borderRadius: 'var(--radius-container)',
        borderWidth: '3px 1.5px 1.5px 1.5px',
        borderStyle: 'solid',
        borderColor: 'transparent #0B5CAB #0B5CAB #0B5CAB',
        backgroundImage:
          'linear-gradient(#FFFFFF, #FFFFFF), linear-gradient(135deg, #0A2857 0%, #0B5CAB 55%, #14B8E6 100%)',
        backgroundOrigin: 'padding-box, border-box',
        backgroundClip: 'padding-box, border-box',
        boxShadow: 'var(--shadow-med)',
      },
      'variant:proof': {
        borderRadius: 'var(--radius-container)',
        borderWidth: '1px 1px 1px 4px',
        borderStyle: 'solid',
        borderColor: '#DDE4ED #DDE4ED #DDE4ED #0F766E',
        backgroundColor: '#FFFFFF',
        boxShadow: 'var(--shadow-low)',
      },
    },
    badge: {
      base: {
        borderRadius: 'var(--radius-full)',
        fontWeight: '600',
      },
    },
    'top-nav': {
      base: {
        backgroundColor: '#FFFFFF',
        borderBottomWidth: '1px',
        borderBottomStyle: 'solid',
        borderBottomColor: '#DDE4ED',
        paddingInline: 'max(16px, calc((100% - 1240px) / 2))',
        position: 'sticky',
        top: '0',
        zIndex: '40',
        minHeight: '76px',
      },
    },
    'top-nav-item': {
      base: {
        whiteSpace: 'nowrap',
        fontWeight: '500',
      },
    },
    heading: {
      'level:1': {
        fontWeight: '800',
        letterSpacing: '-0.03em',
        lineHeight: '1.1',
        fontSize: 'clamp(2.15rem, 3.8vw, 3.15rem)',
      },
      'level:2': {
        fontWeight: '700',
        letterSpacing: '-0.025em',
        lineHeight: '1.18',
        fontSize: 'clamp(1.6rem, 2.5vw, 2.25rem)',
      },
      'level:3': {
        fontWeight: '700',
        letterSpacing: '-0.015em',
      },
    },
    section: {
      'variant:band-hero': {
        backgroundColor: '#F5F7FA',
        paddingBlockStart: '72px',
        paddingBlockEnd: '96px',
        paddingInline: '0px',
      },
      'variant:band-page': {
        backgroundColor: '#F5F7FA',
        paddingBlock: '92px',
        paddingInline: '0px',
      },
      'variant:band-surface': {
        backgroundColor: '#FFFFFF',
        paddingBlock: '92px',
        paddingInline: '0px',
      },
      'variant:band-pale': {
        backgroundColor: '#EAF4FB',
        paddingBlock: '92px',
        paddingInline: '0px',
      },
      'variant:band-footer': {
        backgroundColor: '#FFFFFF',
        paddingBlock: '64px',
        paddingInline: '0px',
      },
    },
    code: {
      base: {
        fontFamily: 'var(--font-family-code)',
        fontVariantNumeric: 'tabular-nums',
      },
    },
  },
  adaptations: {
    rules: [
      {
        when: {width: {below: 'md'}},
        value: {
          components: {
            section: {
              'variant:band-hero': {
                paddingBlockStart: '36px',
                paddingBlockEnd: '56px',
              },
              'variant:band-page': {
                paddingBlock: '56px',
              },
              'variant:band-surface': {
                paddingBlock: '56px',
              },
              'variant:band-pale': {
                paddingBlock: '56px',
              },
              'variant:band-footer': {
                paddingBlock: '48px',
              },
            },
          },
        },
      },
    ],
  },
});
