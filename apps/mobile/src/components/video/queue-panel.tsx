import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/lib/api/endpoints';
import type { VideoState } from '@/lib/api/types';
import { radius, spacing } from '@/theme';

const REFRESH_MS = 15_000;

/** The patient's video state, refreshed while the screen is open (the doctor calls people in turn). */
export function useVideoState(appointmentId: string, active: boolean) {
  const [state, setState] = useState<VideoState | null>(null);
  useEffect(() => {
    if (!active) {
      setState(null);
      return;
    }
    let alive = true;
    const load = () =>
      api
        .videoState(appointmentId)
        .then((v) => alive && setState(v))
        .catch(() => undefined); // keep the last state; try again next tick
    void load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [appointmentId, active]);
  return state;
}

/** Serial number, who is being seen now, and how many are ahead. */
export function QueuePanel({ state, tone = 'surface' }: { state: VideoState; tone?: 'surface' | 'onPrimary' }) {
  const { colors } = useAppTheme();
  const q = state.queue;
  if (!q) return null;
  const onPrimary = tone === 'onPrimary';
  const fg = onPrimary ? colors.onPrimary : colors.onSurface;
  const sub = onPrimary ? colors.onPrimary : colors.onSurfaceVariant;
  const box = onPrimary ? 'rgba(255,255,255,0.16)' : colors.surfaceVariant;

  if (state.ready) {
    return (
      <View style={[styles.turn, { backgroundColor: onPrimary ? colors.onPrimary : colors.goodContainer }]} accessibilityLiveRegion="assertive">
        <Icon name="bell-ring" size={20} color={onPrimary ? colors.primary : colors.onGood} />
        <Text variant="titleSmall" style={[styles.flex, styles.bold, { color: onPrimary ? colors.primary : colors.onGood }]}>
          It is your turn (serial {q.serial}). Join the call now.
        </Text>
      </View>
    );
  }

  const status =
    q.nowServing === null
      ? q.ahead === q.serial - 1
        ? 'The doctor has not started yet'
        : 'The doctor is calling the next patient'
      : q.ahead === 0
        ? 'You are next'
        : `${q.ahead} ${q.ahead === 1 ? 'patient' : 'patients'} before you`;

  return (
    <View style={styles.gap} accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <Stat label="Your serial" value={String(q.serial)} fg={fg} sub={sub} bg={box} big />
        <Stat label="Now seeing" value={q.nowServing === null ? '—' : String(q.nowServing)} fg={fg} sub={sub} bg={box} />
        <Stat label="Before you" value={String(q.ahead)} fg={fg} sub={sub} bg={box} />
      </View>
      <Text variant="bodySmall" style={{ color: sub }}>
        {status}. Join turns on when the doctor calls you.
      </Text>
    </View>
  );
}

function Stat({ label, value, fg, sub, bg, big }: { label: string; value: string; fg: string; sub: string; bg: string; big?: boolean }) {
  return (
    <View style={[styles.stat, { backgroundColor: bg }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant={big ? 'headlineMedium' : 'titleLarge'} style={[styles.bold, { color: fg }]}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: sub }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  gap: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm, borderRadius: radius.md },
  turn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
