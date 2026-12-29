import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';

import { useAppTheme } from '@/hooks/use-app-theme';
import { isGmail, normalizeEmail, videoEmailError } from '@/lib/video';
import { spacing } from '@/theme';

/** Email input for the Google account that joins the Meet. */
export function VideoEmailField({
  value,
  onChange,
  showError,
  label = 'Google account (Gmail)',
  who = 'you',
}: {
  value: string;
  onChange: (v: string) => void;
  showError?: boolean;
  label?: string;
  /** "you" (patient) or "doctor" wording */
  who?: 'you' | 'doctor';
}) {
  const error = videoEmailError(value);
  const v = normalizeEmail(value);
  return (
    <View>
      <TextInput
        mode="outlined"
        label={label}
        placeholder="name@gmail.com"
        value={value}
        onChangeText={onChange}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        error={showError && !!error}
        left={<TextInput.Icon icon="google" />}
      />
      {showError && error ? (
        <HelperText type="error">{error}</HelperText>
      ) : v && !error && !isGmail(v) ? (
        <HelperText type="info">Not a Gmail address: make sure it is a Google account, or you will not be able to join.</HelperText>
      ) : (
        <HelperText type="info">
          {who === 'you'
            ? 'Only this Google account can join the call. Use the one you are signed in with on your phone.'
            : 'The Google account you will join Meet with. Only you and the patient are invited.'}
        </HelperText>
      )}
    </View>
  );
}

/** Ask for (or change) the email, then run onSubmit. */
export function VideoEmailDialog({
  visible,
  title,
  initial,
  confirmLabel,
  who,
  note,
  busy,
  error,
  onDismiss,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  initial: string;
  confirmLabel: string;
  who: 'you' | 'doctor';
  note?: string;
  busy?: boolean;
  error?: string | null;
  onDismiss: () => void;
  onSubmit: (email: string) => void;
}) {
  const { colors } = useAppTheme();
  const [value, setValue] = useState(initial);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (visible) {
      setValue(initial);
      setTried(false);
    }
  }, [visible, initial]);

  const submit = () => {
    setTried(true);
    if (!videoEmailError(value)) onSubmit(normalizeEmail(value));
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={busy ? undefined : onDismiss}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content style={styles.gap}>
          {note ? (
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              {note}
            </Text>
          ) : null}
          <VideoEmailField value={value} onChange={setValue} showError={tried} who={who} />
          {error ? (
            <Text variant="bodySmall" style={{ color: colors.error }}>
              {error}
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss} disabled={busy}>
            Cancel
          </Button>
          <Button mode="contained" onPress={submit} loading={busy} disabled={busy}>
            {confirmLabel}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

/** Demo mode: explain what would happen instead of opening a made-up link. */
export function DemoMeetDialog({ url, email, onDismiss }: { url: string | null; email: string | null; onDismiss: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Portal>
      <Dialog visible={!!url} onDismiss={onDismiss}>
        <Dialog.Icon icon="video-outline" />
        <Dialog.Title style={styles.center}>Google Meet would open now</Dialog.Title>
        <Dialog.Content style={styles.gap}>
          <Text variant="bodyMedium">
            In the real app this opens the meeting in Google Meet{email ? `, signed in as ${email}` : ''}.
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            Demo mode: {url} is not a real meeting.
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>OK</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  center: { textAlign: 'center' },
});
