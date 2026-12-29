import { Fragment, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Divider, RadioButton, Text } from 'react-native-paper';

import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { accountApi } from '@/lib/api/account';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { useAuth } from '@/lib/auth-store';
import { languageNames, settingsStore, useSettings, type Language } from '@/lib/settings-store';
import { spacing } from '@/theme';

export default function LanguageScreen() {
  const { colors } = useAppTheme();
  const { language } = useSettings();
  const [snack, setSnack] = useState<string | null>(null);
  const { role, server } = useAuth();
  const savesToServer = !USE_MOCK_API && role === 'patient' && !!server?.patient;

  const choose = async (next: Language) => {
    const before = language;
    settingsStore.set({ language: next });
    setSnack(`Language set to ${languageNames[next]}`);
    if (!savesToServer) return;
    try {
      // also used for SMS, notifications and AI answers
      await accountApi.updatePatient({ preferredLanguage: next === 'bn' ? 'BN' : 'EN' });
    } catch (err) {
      settingsStore.set({ language: before });
      setSnack(errorMessage(err));
    }
  };

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      <Group label="App language">
        <RadioButton.Group
          value={language}
          onValueChange={(v) => void choose(v as Language)}>
          {(Object.keys(languageNames) as Language[]).map((l, i) => (
            <Fragment key={l}>
              {i > 0 ? <Divider /> : null}
              <RadioButton.Item label={languageNames[l]} value={l} position="leading" labelStyle={styles.label} />
            </Fragment>
          ))}
        </RadioButton.Group>
      </Group>
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        Bangla translations are being added. Some screens may still show English.
      </Text>
    </SubScreen>
  );
}

const styles = StyleSheet.create({ label: { textAlign: 'left', marginLeft: spacing.sm } });
