import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Button, Dialog, Divider, List, Portal, Switch, Text } from 'react-native-paper';

import { DisclaimerBanner } from '@/components/disclaimer-banner';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { aiApi } from '@/lib/api/ai';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { doctors } from '@/lib/mock-data';
import { spacing } from '@/theme';

type Access = { id: string; name: string; specialty: string; initials: string; granted: string; on: boolean };

export default function ConsentScreen() {
  const { colors } = useAppTheme();
  const [access, setAccess] = useState<Access[]>(
    doctors.slice(0, 3).map((d, i) => ({
      id: d.id,
      name: d.name,
      specialty: d.specialty,
      initials: d.initials,
      granted: ['28 Nov 2026', '15 Sep 2026', '02 Oct 2026'][i],
      on: i !== 2,
    })),
  );
  const [aiUse, setAiUse] = useState<boolean | null>(USE_MOCK_API ? true : null);
  const [aiBusy, setAiBusy] = useState(false);

  // real API: the patient's AI consent (needed for the assistant and the AI tools)
  useEffect(() => {
    if (USE_MOCK_API) return;
    aiApi.consent().then(
      (c) => setAiUse(c.granted),
      () => setAiUse(false),
    );
  }, []);

  const changeAi = (on: boolean) => {
    if (USE_MOCK_API) {
      setAiUse(on);
      return;
    }
    setAiBusy(true);
    (on ? aiApi.grantConsent() : aiApi.revokeConsent()).then(
      (c) => {
        setAiBusy(false);
        setAiUse(c.granted);
        setSnack(c.granted ? 'AI features turned on' : 'AI features turned off');
      },
      (err: unknown) => {
        setAiBusy(false);
        setSnack(errorMessage(err));
      },
    );
  };
  const [confirm, setConfirm] = useState<Access | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  const set = (id: string, on: boolean) => setAccess((a) => a.map((x) => (x.id === id ? { ...x, on } : x)));

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
        Choose which doctors can see your medical records. You can withdraw access any time; it takes effect
        immediately.
      </Text>

      <Group label="Doctors with access">
        {access.map((a, i) => (
          <View key={a.id}>
            {i > 0 ? <Divider /> : null}
            <List.Item
              title={a.name}
              description={`${a.specialty} · ${a.on ? `since ${a.granted}` : 'Access withdrawn'}`}
              left={() => (
                <Avatar.Text size={40} label={a.initials} style={[styles.avatar, { backgroundColor: colors.primaryContainer }]} color={colors.onPrimaryContainer} />
              )}
              right={() => (
                <Switch
                  value={a.on}
                  accessibilityLabel={`Record access for ${a.name}`}
                  onValueChange={(v) => {
                    if (v) {
                      set(a.id, true);
                      setSnack(`${a.name} can see your records`);
                    } else setConfirm(a);
                  }}
                />
              )}
            />
          </View>
        ))}
      </Group>

      <Group label="AI features">
        <List.Item
          title="Use AI features"
          description="AI assistant, symptom check, medicine check and guide. What you send is processed privately and never used to train models."
          descriptionNumberOfLines={4}
          left={(p) => <List.Icon {...p} icon="robot-outline" color={colors.primary} />}
          right={() => <Switch value={!!aiUse} disabled={aiUse === null || aiBusy} onValueChange={changeAi} accessibilityLabel="Use AI features" />}
        />
      </Group>

      <DisclaimerBanner compact />

      <Portal>
        <Dialog visible={!!confirm} onDismiss={() => setConfirm(null)}>
          <Dialog.Icon icon="shield-off-outline" />
          <Dialog.Title style={styles.center}>Withdraw access?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              {confirm?.name} will no longer see your records. Past consultation notes they wrote stay in your history.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirm(null)}>Cancel</Button>
            <Button
              textColor={colors.error}
              onPress={() => {
                if (confirm) {
                  set(confirm.id, false);
                  setSnack(`Access withdrawn from ${confirm.name}`);
                }
                setConfirm(null);
              }}>
              Withdraw
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  avatar: { marginLeft: spacing.sm },
  center: { textAlign: 'center' },
});
