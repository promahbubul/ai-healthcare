import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Avatar, Button, Dialog, Divider, HelperText, IconButton, List, Portal, SegmentedButtons, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { dobError, maskDob } from '@/lib/auth-store';
import { familyStore, useFamily } from '@/lib/family-store';
import { spacing } from '@/theme';

const initials = (n: string) =>
  n
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function FamilyScreen() {
  const { colors } = useAppTheme();
  const { members, loading, error } = useFamily();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Child');
  const [dob, setDob] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const dobMsg = dobError(dob);
  const nameOk = name.trim().length >= 2;

  const add = () => {
    setTried(true);
    if (!nameOk || dobMsg) return;
    setSaving(true);
    void familyStore.add({ name: name.trim(), relation, dob }).then((err) => {
      setSaving(false);
      if (err) {
        setSnack(err);
        return;
      }
      setSnack(`${name.trim()} added`);
      setName('');
      setDob('');
      setTried(false);
      setOpen(false);
    });
  };

  const remove = (id: string, memberName: string) => {
    void familyStore.remove(id).then((err) => setSnack(err ?? `${memberName} removed`));
  };

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        <Button mode="contained" icon="account-plus-outline" onPress={() => setOpen(true)}>
          Add family member
        </Button>
      }>
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        Book appointments and keep records for family members from your account.
      </Text>

      {loading && members.length === 0 ? (
        <ActivityIndicator style={styles.empty} />
      ) : error && members.length === 0 ? (
        <View style={styles.empty}>
          <Text variant="bodyMedium">{error}</Text>
          <Button onPress={() => void familyStore.reload()}>Try again</Button>
        </View>
      ) : members.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="account-group-outline" size={40} color={colors.onSurfaceVariant} />
          <Text variant="titleSmall">No family members yet</Text>
        </View>
      ) : (
        <Group>
          {members.map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Divider /> : null}
              <List.Item
                title={m.name}
                description={m.age === null ? m.relation : `${m.relation} · ${m.age} yrs`}
                left={() => (
                  <Avatar.Text size={40} label={initials(m.name)} style={[styles.avatar, { backgroundColor: colors.secondaryContainer }]} color={colors.onSecondaryContainer} />
                )}
                right={() => (
                  <IconButton
                    icon="trash-can-outline"
                    accessibilityLabel={`Remove ${m.name}`}
                    onPress={() => remove(m.id, m.name)}
                  />
                )}
              />
            </View>
          ))}
        </Group>
      )}

      <Portal>
        <Dialog visible={open} onDismiss={() => setOpen(false)}>
          <Dialog.Title>Add family member</Dialog.Title>
          <Dialog.Content style={styles.dialog}>
            <TextInput mode="outlined" label="Full name" value={name} onChangeText={setName} error={tried && !nameOk} />
            <View>
              <TextInput
                mode="outlined"
                label="Date of birth (DD/MM/YYYY)"
                value={dob}
                onChangeText={(t) => setDob(maskDob(t))}
                keyboardType="number-pad"
                error={tried && !!dobMsg}
              />
              <HelperText type="error" visible={tried && !!dobMsg}>
                {dobMsg}
              </HelperText>
            </View>
            <SegmentedButtons
              value={relation}
              onValueChange={setRelation}
              buttons={[
                { value: 'Child', label: 'Child' },
                { value: 'Spouse', label: 'Spouse' },
                { value: 'Parent', label: 'Parent' },
              ]}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!name.trim() || saving} loading={saving} onPress={add}>
              Add
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  avatar: { marginLeft: spacing.sm },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  dialog: { gap: spacing.md },
});
