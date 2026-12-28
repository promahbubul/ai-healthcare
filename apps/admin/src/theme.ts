import { createTheme } from '@mui/material/styles';

/**
 * Same calm teal accent as the mobile app (readme §12): neutral surfaces,
 * restrained accent, status always paired with an icon and a label.
 */
export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'class' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#0f766e', contrastText: '#ffffff' },
        secondary: { main: '#3d6383' },
        success: { main: '#0a8a1f' },
        warning: { main: '#b26a00' },
        error: { main: '#c62828' },
        background: { default: '#f6f8f7', paper: '#ffffff' },
        text: { primary: '#171a1c', secondary: '#55615f' },
        divider: '#dfe5e3',
      },
    },
    dark: {
      palette: {
        primary: { main: '#5fd0c3', contrastText: '#06302c' },
        secondary: { main: '#9ec5e6' },
        success: { main: '#6fdc80' },
        warning: { main: '#fcd27a' },
        error: { main: '#f6a3a4' },
        background: { default: '#111413', paper: '#191c1b' },
        text: { primary: '#e3e8e6', secondary: '#a9b4b2' },
        divider: '#2c3331',
      },
    },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", system-ui, -apple-system, Roboto, "Noto Sans Bengali", sans-serif',
    h4: { fontWeight: 700, fontSize: '1.6rem' },
    h6: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiCard: { defaultProps: { variant: 'outlined' } },
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
  },
});

/** shown in tables and timestamps: stored in UTC, displayed in Bangladesh time (readme §8) */
export const TIME_ZONE = 'Asia/Dhaka';

export const fmtDateTime = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE }).format(new Date(iso))
    : '—';
export const fmtDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: TIME_ZONE }).format(new Date(iso)) : '—';
export const fmtNumber = (n: number) => new Intl.NumberFormat('en-US').format(n);
/** +8801712345678 -> +880 1712-345678 */
export const fmtPhone = (e164: string) => {
  const m = e164.match(/^\+880(\d{4})(\d{6})$/);
  return m ? `+880 ${m[1]}-${m[2]}` : e164;
};
