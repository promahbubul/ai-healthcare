import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PasswordInput, PasswordStrength } from '@/components/password-input';
import { useAppTheme } from '@/hooks/use-app-theme';
import { authStore, passwordError } from '@/lib/auth-store';
import { spacing } from '@/theme';

/**
 * First login of an account an admin made (a doctor added in person): the
 * temporary password the admin gave must be replaced before the app opens.
 * Nothing else is reachable until then; logging out is the only other way.
 */
export default function SetPasswordScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentError = !current ? 'Enter the temporary password you were given' : null;
  const pwError = passwordError(password) ?? (password && password === current ? 'Choose a password different from the temporary one' : null);
  const confirmError = confirm !== password ? 'Passwords do not match' : null;

  const submit = () => {
    setSubmitted(true);
    setError(null);
    if (currentError || pwError || confirmError) return;
    setSaving(true);
    setTimeout(() => {
      // on success the app opens by itself (the root layout watches the flag)
      const err = authStore.changeTemporaryPassword(current, password);
      setSaving(false);
      if (err) setError(err);
    }, 600);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <View style={[styles.iconCircle, { backgroundColor: colors.primaryContainer }]}>
            <Icon name="lock-reset" size={32} color={colors.onPrimaryContainer} />
          </View>
          <Text variant="headlineSmall" style={styles.title}>
            Choose your own password
          </Text>
          <Text variant="bodyMedium" style={[styles.center, { color: colors.onSurfaceVariant }]}>
            Your account was set up by our team with a temporary password. Replace it with one only you know before you continue.
          </Text>
        </View>

        <View>
          <PasswordInput
            label="Temporary password"
            value={current}
            onChangeText={setCurrent}
            autoComplete="current-password"
            textContentType="password"
            error={!!(submitted && currentError)}
          />
          <HelperText type="error" visible={!!(submitted && currentError)} style={styles.helper}>
            {currentError}
          </HelperText>
        </View>

        <View>
          <PasswordInput
            label="New password"
            value={password}
            onChangeText={setPassword}
            autoComplete="new-password"
            textContentType="newPassword"
            error={!!(submitted && pwError)}
          />
          <PasswordStrength password={password} />
          <HelperText type={submitted && pwError ? 'error' : 'info'} visible style={styles.helper}>
            {submitted && pwError ? pwError : 'At least 8 characters with letters and numbers'}
          </HelperText>
        </View>

        <View>
          <PasswordInput
            label="Confirm new password"
            value={confirm}
            onChangeText={setConfirm}
            onSubmitEditing={submit}
            autoComplete="new-password"
            textContentType="newPassword"
            error={!!(submitted && confirmError)}
          />
          <HelperText type="error" visible={!!(submitted && confirmError)} style={styles.helper}>
            {confirmError}
          </HelperText>
        </View>

        {error ? (
          <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
            <Icon name="alert-circle-outline" size={20} color={colors.onErrorContainer} />
            <Text variant="bodyMedium" style={[styles.flex, { color: colors.onErrorContainer }]}>
              {error}
            </Text>
          </View>
        ) : null}

        <Button mode="contained" onPress={submit} loading={saving} disabled={saving} contentStyle={styles.bigButton} labelStyle={styles.bigLabel}>
          Save and continue
        </Button>
        <Button compact onPress={() => authStore.logout()} disabled={saving}>
          Log out
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.xl, gap: spacing.sm },
  head: { alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  iconCircle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  title: { fontWeight: '700', textAlign: 'center' },
  center: { textAlign: 'center' },
  helper: { minHeight: 20 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: 12 },
  bigButton: { height: 52 },
  bigLabel: { fontSize: 16 },
});
