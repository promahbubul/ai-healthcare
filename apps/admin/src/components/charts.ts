import { useColorScheme } from '@mui/material/styles';

/**
 * Categorical chart colors, fixed order, never cycled: slots 1–3 (blue, orange, aqua),
 * stepped separately for each mode and checked with the dataviz palette validator
 * on #ffffff / #191c1b (CVD ΔE ≥ 12.6). In light mode orange and aqua sit below 3:1
 * against white, so every chart also has a legend, a tooltip and a table view.
 */
const SERIES = {
  light: ['#257de0', '#f47230', '#00b894'],
  dark: ['#338ced', '#e76624', '#00a888'],
} as const;

export function useChartColors() {
  const { mode, systemMode } = useColorScheme();
  const dark = (mode === 'system' ? systemMode : mode) === 'dark';
  return {
    series: SERIES[dark ? 'dark' : 'light'],
    surface: dark ? '#191c1b' : '#ffffff',
    grid: dark ? '#2c3331' : '#e6ebe9',
    text: dark ? '#a9b4b2' : '#55615f',
  };
}
