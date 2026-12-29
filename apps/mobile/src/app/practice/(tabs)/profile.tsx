import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Button, Card, Chip, Dialog, Divider, HelperText, List, Portal, Snackbar, Switch, Text, TextInput } from 'react-native-paper';

import { ErrorNotice, LoadingState } from '@/components/request-state';
import { Screen } from '@/components/screen';
import { StatusPill } from '@/components/status-pill';
import { useAppTheme } from '@/hooks/use-app-theme';
import { errorMessage } from '@/lib/api/client';
import { practiceApi } from '@/lib/api/practice';
import { DAILY_LIMIT } from '@/lib/api/practice-types';
import { authStore } from '@/lib/auth-store';
import { useMyPractice, VERIFICATION } from '@/lib/practice';
import { spacing } from '@/theme';
import { useThemeMode } from '@/theme/theme-mode';

export default function PracticeProfileScreen() {
  const { colors } = useAppTheme();
  const { scheme, toggle } = useThemeMode();
  const profile = useMyPractice();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const p = profile.data;
  const go = (href: string) => router.push(href as Href);

  const [limitOpen, setLimitOpen] = useState(false);

  const saveLimit = async (value: number) => {
    setSaving(true);
    try {
      profile.setData(await practiceApi.updateMe({ dailyBookingLimit: value }));
      setLimitOpen(false);
      setSnack(`Up to ${value} bookings a day. When a day is full, patients pick another date.`);
    } catch (e) {
      setSnack(errorMessage(e) || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const setAutoConfirm = async (value: boolean) => {
    if (!p) return;
    setSaving(true);
    try {
      profile.setData(await practiceApi.updateMe({ autoConfirmBookings: value }));
      setSnack(value ? 'New bookings are confirmed automatically' : 'You will confirm each booking yourself');
    } catch {
      setSnack('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Screen title="Profile">
        {profile.loading && !p ? <LoadingState label="Loading…" /> : null}
        {profile.error ? <ErrorNotice message={profile.error} onRetry={() => void profile.run()} /> : null}
        {p ? (
          <>
            <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
              <Card.Content style={styles.head}>
                <Avatar.Icon size={56} icon="stethoscope" style={{ backgroundColor: colors.primaryContainer }} color={colors.onPrimaryContainer} />
                <View style={styles.flex}>
                  <Text variant="titleLarge" style={styles.bold}>
                    {p.fullName}
                  </Text>
                  <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
                    {p.specialties.map((s) => s.name).join(', ') || 'No specialty yet'}
                  </Text>
                  <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                    {p.registrationNumber ? `BMDC ${p.registrationNumber}` : 'BMDC number not added'}
                  </Text>
                  <StatusPill {...VERIFICATION[p.verificationStatus]} />
                </View>
              </Card.Content>
              <Divider />
              <View style={styles.facts}>
                <Fact label="Fee" value={p.consultationFee ? `৳${p.consultationFee}` : '—'} />
                <Fact label="Experience" value={p.experienceYears !== null ? `${p.experienceYears} yrs` : '—'} />
                <Fact label="Languages" value={p.languages.length ? p.languages.map((l) => (l === 'bn' ? 'বাংলা' : 'English')).join(', ') : '—'} />
              </View>
            </Card>

            <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
              <List.Item
                title="Practice profile"
                description="Bio, fee, languages, specialties"
                left={(lp) => <List.Icon {...lp} icon="card-account-details-outline" color={colors.primary} />}
                right={(rp) => <List.Icon {...rp} icon="chevron-right" />}
                onPress={() => go('/practice/edit-profile')}
              />
              <Divider />
              <List.Item
                title="Availability"
                description="Weekly hours and time off"
                left={(lp) => <List.Icon {...lp} icon="calendar-clock" color={colors.primary} />}
                right={(rp) => <List.Icon {...rp} icon="chevron-right" />}
                onPress={() => go('/practice/availability')}
              />
              <Divider />
              <List.Item
                title="Verification"
                description={VERIFICATION[p.verificationStatus].label}
                left={(lp) => <List.Icon {...lp} icon="check-decagram-outline" color={colors.primary} />}
                right={(rp) => <List.Icon {...rp} icon="chevron-right" />}
                onPress={() => go('/practice/verification')}
              />
              <Divider />
              <List.Item
                title="Confirm bookings automatically"
                description="Off: you confirm each new booking"
                left={(lp) => <List.Icon {...lp} icon="calendar-check" color={colors.primary} />}
                right={() => <Switch value={p.autoConfirmBookings} disabled={saving} onValueChange={(v) => void setAutoConfirm(v)} />}
              />
              <Divider />
              <List.Item
                title="Bookings per day"
                description={`At most ${p.dailyBookingLimit} patients a day, online and clinic together`}
                descriptionNumberOfLines={2}
                left={(lp) => <List.Icon {...lp} icon="account-multiple-check-outline" color={colors.primary} />}
                right={() => (
                  <Text variant="titleMedium" style={[styles.bold, styles.limitValue, { color: colors.primary }]}>
                    {p.dailyBookingLimit}
                  </Text>
                )}
                onPress={() => setLimitOpen(true)}
                accessibilityLabel={`Bookings per day: ${p.dailyBookingLimit}. Change`}
              />
              <Divider />
              <List.Item
                title="Dark mode"
                left={(lp) => <List.Icon {...lp} icon="theme-light-dark" color={colors.primary} />}
                right={() => <Switch value={scheme === 'dark'} onValueChange={toggle} />}
              />
            </Card>
          </>
        ) : null}

        <Button mode="text" icon="logout" textColor={colors.error} onPress={() => setLogoutOpen(true)}>
          Log out
        </Button>
      </Screen>

      <Portal>
        {p && limitOpen ? (
          <DailyLimitDialog
            visible
            initial={p.dailyBookingLimit}
            busy={saving}
            onDismiss={() => setLimitOpen(false)}
            onSave={(n) => void saveLimit(n)}
          />
        ) : null}
        <Dialog visible={logoutOpen} onDismiss={() => setLogoutOpen(false)}>
          <Dialog.Icon icon="logout" />
          <Dialog.Title style={styles.center}>Log out?</Dialog.Title>
          <Dialog.Actions>
            <Button onPress={() => setLogoutOpen(false)}>Cancel</Button>
            <Button
              textColor={colors.error}
              onPress={() => {
                setLogoutOpen(false);
                authStore.logout();
              }}>
              Log out
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>
        {snack ?? ''}
      </Snackbar>
    </>
  );
}

const LIMIT_CHOICES = [20, 25, 30, 40];

/** pick how many patients the doctor takes a day; bookings stop once the day is full */
function DailyLimitDialog({
  visible,
  initial,
  busy,
  onDismiss,
  onSave,
}: {
  visible: boolean;
  initial: number;
  busy: boolean;
  onDismiss: () => void;
  onSave: (n: number) => void;
}) {
  const { colors } = useAppTheme();
  // mounted only while open, so it starts from the saved value each time
  const [text, setText] = useState(String(initial));

  const n = Number(text);
  const valid = /^\d+$/.test(text) && n >= DAILY_LIMIT.min && n <= DAILY_LIMIT.max;
  return (
    <Dialog visible={visible} onDismiss={busy ? undefined : onDismiss}>
      <Dialog.Icon icon="account-multiple-check-outline" />
      <Dialog.Title style={styles.center}>Bookings per day</Dialog.Title>
      <Dialog.Content style={styles.limitBody}>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          Patients can book until this many have booked for a day, online and clinic together. After that the day shows Full and new
          bookings stop. Bookings you already have stay.
        </Text>
        <View style={styles.limitChips}>
          {LIMIT_CHOICES.map((c) => (
            <Chip key={c} mode={n === c ? 'flat' : 'outlined'} selected={n === c} onPress={() => setText(String(c))} disabled={busy}>
              {String(c)}
            </Chip>
          ))}
        </View>
        <TextInput
          mode="outlined"
          label="Patients a day"
          value={text}
          onChangeText={(t) => setText(t.replace(/[^0-9]/g, '').slice(0, 3))}
          keyboardType="number-pad"
          disabled={busy}
        />
        <HelperText type={valid ? 'info' : 'error'} visible style={styles.noPad}>
          {valid ? `New bookings stop at ${n} a day.` : `Enter a number from ${DAILY_LIMIT.min} to ${DAILY_LIMIT.max}.`}
        </HelperText>
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDismiss} disabled={busy}>
          Cancel
        </Button>
        <Button mode="contained" onPress={() => onSave(n)} disabled={!valid || busy || n === initial} loading={busy}>
          Save
        </Button>
      </Dialog.Actions>
    </Dialog>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.fact}>
      <Text variant="titleSmall" style={styles.bold} numberOfLines={1}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  bold: { fontWeight: '700' },
  center: { textAlign: 'center' },
  head: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  facts: { flexDirection: 'row', paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  fact: { flex: 1, alignItems: 'center', gap: 2 },
  limitValue: { alignSelf: 'center' },
  limitBody: { gap: spacing.md },
  limitChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  noPad: { paddingHorizontal: 0, marginTop: -spacing.sm },
});
