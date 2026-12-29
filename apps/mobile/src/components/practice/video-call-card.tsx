import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Text } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { useVideoJoin } from '@/components/video/use-video-join';
import { VideoEmailDialog } from '@/components/video/video-email';
import { useAppTheme } from '@/hooks/use-app-theme';
import { formatTime } from '@/lib/appointments-store';
import { practiceApi } from '@/lib/api/practice';
import type { DoctorAppointment } from '@/lib/api/practice-types';
import { useOnFocus } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

/** Online visits: open the Google Meet. Only the doctor and the patient are invited. */
export function VideoCallCard({ appointment: a, onError }: { appointment: DoctorAppointment; onError: (m: string) => void }) {
  const { colors } = useAppTheme();
  const state = useRequest(practiceApi.videoState);
  const { run } = state;
  const load = useCallback(() => run(a.id), [run, a.id]);
  useOnFocus(load);
  const [asking, setAsking] = useState<'join' | 'change' | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  // while the email dialog is open, errors show in it
  const call = useVideoJoin((m) => (asking ? setDialogError(m) : onError(m)));

  const v = state.data;
  if (a.type !== 'ONLINE' || !v || v.blockedBy === 'VISIT_ENDED' || v.blockedBy === 'NOT_ONLINE') return null;

  const blocked = v.blockedBy === 'TOO_EARLY' || v.blockedBy === 'NOT_CONFIRMED';

  /** the server creates the Meet on the first join, or updates the invite if the email changed */
  const open = async (email: string | undefined) => {
    setDialogError(null);
    if (await call.join(() => practiceApi.joinVideo(a.id, email))) {
      setAsking(null);
      void load();
    }
  };

  const submitEmail = (email: string) => {
    if (blocked) {
      // too early to open: keep it, it is sent with the first join
      state.setData({ ...v, email });
      setAsking(null);
    } else void open(email);
  };

  return (
    <Card mode="outlined" style={{ borderColor: v.ready ? colors.primary : colors.outlineVariant, backgroundColor: colors.surface }}>
      <Card.Content style={styles.gap}>
        <View style={styles.row}>
          <View style={[styles.badge, { backgroundColor: colors.primaryContainer }]}>
            <Icon name="video-outline" size={22} color={colors.onPrimaryContainer} />
          </View>
          <View style={styles.flex}>
            <Text variant="titleMedium" style={styles.bold}>
              Video call · Google Meet
            </Text>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              {v.ready
                ? 'The call is open. The patient was notified.'
                : blocked
                  ? v.blockedBy === 'NOT_CONFIRMED'
                    ? 'Confirm the appointment to open the call.'
                    : `Opens at ${formatTime(v.opensAt)}.`
                  : 'Open the call when you are ready. The patient can join after you.'}
            </Text>
          </View>
        </View>

        {v.patientEmailGiven === false ? (
          <View style={[styles.note, { backgroundColor: colors.warningContainer }]}>
            <Icon name="alert-outline" size={18} color={colors.onWarning} />
            <Text variant="bodySmall" style={[styles.flex, { color: colors.onWarning }]}>
              The patient has not given a Google account yet, so the call cannot be created.
            </Text>
          </View>
        ) : null}

        <Button
          mode="contained"
          icon="video"
          disabled={blocked || call.busy || v.patientEmailGiven === false}
          loading={call.busy && !asking}
          onPress={() => (v.email ? void open(v.email) : setAsking('join'))}>
          {v.ready ? 'Rejoin video call' : 'Join video call'}
        </Button>

        <View style={styles.rowBetween}>
          <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]} numberOfLines={2}>
            {v.email ? `You join as ${v.email}` : 'You will be asked for your Google account.'}
          </Text>
          {v.email ? (
            <Button compact onPress={() => setAsking('change')} disabled={call.busy}>
              Change
            </Button>
          ) : null}
        </View>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Only you and the patient are invited. If someone else asks to join, do not let them in.
        </Text>
      </Card.Content>

      {call.dialog}
      <VideoEmailDialog
        visible={!!asking}
        title={asking === 'change' ? 'Join with another account' : 'Your Google account'}
        note="Use the Google account you are signed in with in Meet. Guests do not see each other’s email in the invite."
        initial={v.email ?? ''}
        confirmLabel={blocked ? 'Save' : 'Join call'}
        who="doctor"
        busy={call.busy}
        error={dialogError}
        onDismiss={() => setAsking(null)}
        onSubmit={submitEmail}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.sm },
});
