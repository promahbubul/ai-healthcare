import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, HelperText, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { errorMessage } from '@/lib/api/client';
import { formatTime } from '@/lib/appointments-store';
import { practiceApi } from '@/lib/api/practice';
import type { DoctorAppointment } from '@/lib/api/practice-types';
import { useOnFocus } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { NEW_MEET_URL, openUrl, parseMeetLink } from '@/lib/video';
import { radius, spacing } from '@/theme';

/**
 * Online visits on Google Meet. The doctor makes the meeting in their own Google
 * account, pastes the link here (the patient is notified), and hosts the call,
 * letting in only the patient's booking email.
 */
export function VideoCallCard({ appointment: a, onMessage }: { appointment: DoctorAppointment; onMessage: (m: string) => void }) {
  const { colors } = useAppTheme();
  const state = useRequest(practiceApi.videoState);
  const { run, setData } = state;
  const load = useCallback(() => run(a.id), [run, a.id]);
  useOnFocus(load);

  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const v = state.data;
  if (a.type !== 'ONLINE' || !v || v.blockedBy === 'VISIT_ENDED' || v.blockedBy === 'NOT_ONLINE') return null;

  const blocked = v.blockedBy === 'TOO_EARLY' || v.blockedBy === 'NOT_CONFIRMED';
  const showForm = !blocked && (!v.joinUrl || editing);
  const linkError = parseMeetLink(link) ? null : 'Paste the Meet link, like meet.google.com/abc-defg-hij';

  const open = (url: string) => openUrl(url).catch(() => onMessage('Could not open Google Meet.'));

  const cancelEdit = () => {
    setEditing(false);
    setLink('');
    setTried(false);
    setSaveError(null);
  };

  const save = async () => {
    setTried(true);
    if (linkError) return;
    setSaving(true);
    setSaveError(null);
    try {
      setData(await practiceApi.setVideoLink(a.id, link));
      cancelEdit();
      onMessage('Link sent. The patient can join now.');
    } catch (e) {
      setSaveError(errorMessage(e));
    } finally {
      setSaving(false);
    }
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
              {blocked
                ? v.blockedBy === 'NOT_CONFIRMED'
                  ? 'Confirm the appointment to start the call.'
                  : `You can start the call from ${formatTime(v.opensAt)}.`
                : v.ready
                  ? 'The patient has the link and can join.'
                  : 'Make a Meet link in your Google account and send it here.'}
            </Text>
          </View>
        </View>

        {/* whom to let in */}
        {v.patientEmail ? (
          <View style={[styles.note, { backgroundColor: colors.surfaceVariant }]}>
            <Icon name="account-check-outline" size={18} color={colors.onSurfaceVariant} />
            <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
              Let in only <Text style={styles.bold}>{v.patientEmail}</Text>. If anyone else asks to join, deny them.
            </Text>
          </View>
        ) : (
          <View style={[styles.note, { backgroundColor: colors.warningContainer }]}>
            <Icon name="alert-outline" size={18} color={colors.onWarning} />
            <Text variant="bodySmall" style={[styles.flex, { color: colors.onWarning }]}>
              The patient has not given a Google account yet.
            </Text>
          </View>
        )}

        {showForm ? (
          <View style={styles.gap}>
            <View style={styles.step}>
              <Text variant="labelLarge" style={[styles.stepNum, { color: colors.primary }]}>
                1
              </Text>
              <View style={styles.flex}>
                <Button mode="outlined" icon="video-plus-outline" onPress={() => void open(NEW_MEET_URL)}>
                  Make a Meet link
                </Button>
                <HelperText type="info">Meet opens with a new meeting. Copy its link, then come back.</HelperText>
              </View>
            </View>
            <View style={styles.step}>
              <Text variant="labelLarge" style={[styles.stepNum, { color: colors.primary }]}>
                2
              </Text>
              <View style={styles.flex}>
                <TextInput
                  mode="outlined"
                  label="Paste the Meet link"
                  placeholder="meet.google.com/abc-defg-hij"
                  value={link}
                  onChangeText={setLink}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  error={tried && !!linkError}
                  left={<TextInput.Icon icon="link-variant" />}
                />
                {tried && linkError ? <HelperText type="error">{linkError}</HelperText> : null}
              </View>
            </View>
            {saveError ? (
              <Text variant="bodySmall" style={{ color: colors.error }}>
                {saveError}
              </Text>
            ) : null}
            <View style={styles.actions}>
              {editing ? (
                <Button disabled={saving} onPress={cancelEdit}>
                  Keep current link
                </Button>
              ) : null}
              <Button mode="contained" icon="send" loading={saving} disabled={saving || !v.patientEmail} onPress={() => void save()}>
                Send to patient
              </Button>
            </View>
          </View>
        ) : null}

        {v.joinUrl && !editing ? (
          <View style={styles.gap}>
            <Button mode="contained" icon="video" disabled={blocked} onPress={() => void open(v.joinUrl!)}>
              Join video call
            </Button>
            <View style={styles.rowBetween}>
              <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                {v.joinUrl.replace('https://', '')}
              </Text>
              {!blocked ? (
                <Button compact onPress={() => setEditing(true)}>
                  Change link
                </Button>
              ) : null}
            </View>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              Tip: in Meet, &quot;Add people&quot; with the patient’s email lets them in without asking.
            </Text>
          </View>
        ) : null}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  gap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  stepNum: { width: 16, paddingTop: spacing.md, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.sm },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.sm },
});
