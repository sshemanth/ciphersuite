import {defaultThemeSlug, themes} from './astryx-themes';

/**
 * DealX public and workspace Astryx theme: pre-compiled in themes/dealx/ and
 * loaded via src/astryx-themes.ts with zero runtime style injection.
 */
export const dealxTheme = themes[defaultThemeSlug];

// Backward-compatible export alias for workspace surfaces.
export const ciphersuiteTheme = dealxTheme;
