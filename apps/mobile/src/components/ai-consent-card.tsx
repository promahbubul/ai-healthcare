import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Text } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { aiApi } from '@/lib/api/ai';
import { errorMessage } from '@/lib/api/client';
import { radius, spacing } from '@/theme';

/**
 * Shown when the server needs the patient's AI consent before an AI feature can run.
 * Accepting records it (POST /ai/consent); it can be withdrawn in Consent management.
 */
export function AiConsentCard({ onAccepted }: { onAccepted: () => void }) {
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept = () => {
    setBusy(true);
    setError(null);
    aiApi.grantConsent().then(
      () => {
        setBusy(false);
        onAccepted();
      },
      (err: unknown) => {
        setBusy(false);
        setError(errorMessage(err));
      },
    );
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
      <View style={styles.head}>
        <Icon name="robot-outline" size={24} color={colors.primary} />
        <Text variant="titleMedium" style={styles.bold}>
          Allow AI to help you
        </Text>
      </View>
      <Text variant="bodyMedium">
        To answer, what you type (and, for medicine checks, your medicine and allergy list) is sent to our AI service.
        It is not used to train AI models.
      </Text>
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        AI gives general health information, not a diagnosis. It can be wrong: always follow your own doctor. You can
        withdraw this any time in Consent management.
      </Text>
      <View style={styles.actions}>
        <Button onPress={() => router.push('/legal/privacy')}>Privacy policy</Button>
        <Button mode="contained" onPress={accept} loading={busy} disabled={busy}>
          I agree
        </Button>
      </View>
      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bold: { fontWeight: '700' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
