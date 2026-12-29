import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Checkbox, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { TERMS_VERSION, authStore, useAuth } from '@/lib/auth-store';
import { spacing } from '@/theme';

/** What a doctor agrees to, in short. The full Terms of Service and Privacy Policy are the binding text. */
const DOCTOR_POINTS: { icon: IconName; text: string }[] = [
  { icon: 'shield-account-outline', text: 'This account is yours alone. Keep your password private and do not let anyone else use it.' },
  { icon: 'lock-outline', text: 'Keep patient information confidential and use it only to care for that patient.' },
  { icon: 'stethoscope', text: 'Practise within your BMDC registration and follow its code of conduct, online as in your clinic.' },
  { icon: 'video-outline', text: 'In a video visit, admit only the patient who booked, from the email on the booking.' },
  { icon: 'file-check-outline', text: 'The papers and details you or our team sent on your behalf are true and up to date.' },
  { icon: 'account-cancel-outline', text: 'We may pause your account if your registration lapses or these terms are broken.' },
];

const PATIENT_POINTS: { icon: IconName; text: string }[] = [
  { icon: 'shield-account-outline', text: 'This account is yours alone. Keep your password private.' },
  { icon: 'database-lock-outline', text: 'Your health data is stored securely and used to provide your care.' },
  { icon: 'stethoscope', text: 'This app does not replace emergency care. In an emergency, call 999.' },
];

/**
 * First login of an account an admin made: its owner never saw the terms, so
 * after choosing a password they read and accept them before the app opens.
 */
export default function AcceptTermsScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { role } = useAuth();
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const points = role === 'doctor' ? DOCTOR_POINTS : PATIENT_POINTS;

  const submit = () => {
    if (!agreed) return;
    setError(null);
    setSaving(true);
    setTimeout(() => {
      // on success the app opens by itself (the root layout watches the flag)
      const err = authStore.acceptTerms(TERMS_VERSION);
      setSaving(false);
      if (err) setError(err);
    }, 500);
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={styles.head}>
        <View style={[styles.iconCircle, { backgroundColor: colors.primaryContainer }]}>
          <Icon name="file-document-check-outline" size={32} color={colors.onPrimaryContainer} />
        </View>
        <Text variant="headlineSmall" style={styles.title}>
          Terms of Service
        </Text>
        <Text variant="bodyMedium" style={[styles.center, { color: colors.onSurfaceVariant }]}>
          Our team set up your account. Before you start, please read what you agree to.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        {points.map((p) => (
          <View key={p.text} style={styles.point}>
            <Icon name={p.icon} size={22} color={colors.primary} />
            <Text variant="bodyMedium" style={styles.flex}>
              {p.text}
            </Text>
          </View>
        ))}
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          This is a summary. The full Terms of Service and Privacy Policy (version {TERMS_VERSION}) apply: tap their names
          below to read them.
        </Text>
      </View>

      <Pressable
        onPress={() => setAgreed((a) => !a)}
        style={[styles.agree, { borderColor: colors.outlineVariant, backgroundColor: colors.surface }]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}>
        <Checkbox.Android status={agreed ? 'checked' : 'unchecked'} onPress={() => setAgreed((a) => !a)} />
        <Text variant="bodySmall" style={styles.flex}>
          I agree to the{' '}
          <Text
            style={{ color: colors.primary, textDecorationLine: 'underline' }}
            accessibilityRole="link"
            onPress={(e) => {
              e.stopPropagation();
              router.push('/legal/terms');
            }}>
            Terms of Service
          </Text>{' '}
          and the{' '}
          <Text
            style={{ color: colors.primary, textDecorationLine: 'underline' }}
            accessibilityRole="link"
            onPress={(e) => {
              e.stopPropagation();
              router.push('/legal/privacy');
            }}>
            Privacy Policy
          </Text>.
        </Text>
      </Pressable>

      {error ? (
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <Icon name="alert-circle-outline" size={20} color={colors.onErrorContainer} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onErrorContainer }]}>
            {error}
          </Text>
        </View>
      ) : null}

      <Button mode="contained" onPress={submit} loading={saving} disabled={!agreed || saving} contentStyle={styles.bigButton} labelStyle={styles.bigLabel}>
        Accept and continue
      </Button>
      <Button compact onPress={() => authStore.logout()} disabled={saving}>
        Log out
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.xl, gap: spacing.md },
  head: { alignItems: 'center', gap: spacing.sm },
  iconCircle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  title: { fontWeight: '700', textAlign: 'center' },
  center: { textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 16, padding: spacing.lg, gap: spacing.md },
  point: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  agree: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderWidth: 1, borderRadius: 12, paddingRight: spacing.md, paddingVertical: spacing.xs },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: 12 },
  bigButton: { height: 52 },
  bigLabel: { fontSize: 16 },
});
