import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Button, Card, Dialog, Divider, List, Portal, Snackbar, Switch, Text } from 'react-native-paper';

import { ErrorNotice, LoadingState } from '@/components/request-state';
import { Screen } from '@/components/screen';
import { StatusPill } from '@/components/status-pill';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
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
});
