import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ActivityIndicator, Button, Divider, List, Switch, Text } from 'react-native-paper';

import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { notificationPrefs, type NotificationPrefs } from '@/lib/notifications-store';
import { spacing } from '@/theme';

type Key = 'appointments' | 'medicines' | 'reports' | 'messages' | 'tips' | 'sms' | 'email';

const groups: { label: string; items: { key: Key; title: string; description: string; icon: string }[] }[] = [
  {
    label: 'Notify me about',
    items: [
      { key: 'appointments', title: 'Appointments', description: 'Reminders 1 hour and 1 day before', icon: 'calendar-clock' },
      { key: 'medicines', title: 'Medicine reminders', description: 'At each dose time', icon: 'pill' },
      { key: 'reports', title: 'Reports & results', description: 'When a lab report or AI explanation is ready', icon: 'file-document-outline' },
      { key: 'messages', title: 'Doctor messages', description: 'Replies and follow-up notes', icon: 'message-text-outline' },
      { key: 'tips', title: 'Health tips', description: 'Occasional tips, at most once a week', icon: 'lightbulb-on-outline' },
    ],
  },
  {
    label: 'Also send by',
    items: [
      { key: 'sms', title: 'SMS', description: 'Appointment reminders only', icon: 'message-processing-outline' },
      { key: 'email', title: 'Email', description: 'Receipts and monthly summary', icon: 'email-outline' },
    ],
  },
];

export default function NotificationsScreen() {
  return USE_MOCK_API ? <DemoNotificationsScreen /> : <ServerNotificationsScreen />;
}

const serverItems: { key: keyof NotificationPrefs; title: string; description: string; icon: string }[] = [
  { key: 'appointmentReminders', title: 'Appointment reminders', description: '1 day and 1 hour before a visit', icon: 'calendar-clock' },
  { key: 'medicationReminders', title: 'Medicine reminders', description: 'At each dose time you set', icon: 'pill' },
  {
    key: 'careUpdates',
    title: 'Care updates',
    description: 'Bookings, prescriptions, visit summaries, payments and support replies',
    icon: 'message-text-outline',
  },
];

/** what reaches this phone as a push; everything still shows in the in-app list */
function ServerNotificationsScreen() {
  const { colors } = useAppTheme();
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    notificationPrefs
      .get()
      .then((p) => live && setPrefs(p))
      .catch((err) => live && setError(errorMessage(err)));
    return () => {
      live = false;
    };
  }, [attempt]);

  const toggle = (key: keyof NotificationPrefs, value: boolean) => {
    if (!prefs) return;
    const before = prefs;
    setPrefs({ ...prefs, [key]: value });
    notificationPrefs.set({ [key]: value }).catch((err) => {
      setPrefs(before);
      setSnack(errorMessage(err));
    });
  };

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      {prefs ? (
        <>
          <Group label="Send to this phone">
            {serverItems.map((it, i) => (
              <View key={it.key}>
                {i > 0 ? <Divider /> : null}
                <List.Item
                  title={it.title}
                  description={it.description}
                  left={(p) => <List.Icon {...p} icon={it.icon} color={colors.primary} />}
                  right={() => <Switch value={prefs[it.key]} onValueChange={(v) => toggle(it.key, v)} accessibilityLabel={it.title} />}
                />
              </View>
            ))}
            <Divider />
            <List.Item
              title="Account security"
              description="Password and sign-in alerts. Always on, to keep your account safe."
              left={(p) => <List.Icon {...p} icon="shield-lock-outline" color={colors.primary} />}
              right={() => <Switch value disabled accessibilityLabel="Account security alerts, always on" />}
            />
          </Group>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            Turning one off only stops the alert on your phone. You can still find everything in Notifications in the app.
          </Text>
        </>
      ) : error ? (
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Text variant="bodyMedium">{error}</Text>
          <Button
            mode="outlined"
            onPress={() => {
              setError(null);
              setAttempt((a) => a + 1);
            }}>
            Try again
          </Button>
        </View>
      ) : (
        <ActivityIndicator style={{ marginTop: spacing.lg }} />
      )}
    </SubScreen>
  );
}

function DemoNotificationsScreen() {
  const { colors } = useAppTheme();
  const [on, setOn] = useState<Record<Key, boolean>>({
    appointments: true,
    medicines: true,
    reports: true,
    messages: true,
    tips: false,
    sms: true,
    email: false,
  });

  return (
    <SubScreen>
      {groups.map((g) => (
        <Group key={g.label} label={g.label}>
          {g.items.map((it, i) => (
            <View key={it.key}>
              {i > 0 ? <Divider /> : null}
              <List.Item
                title={it.title}
                description={it.description}
                left={(p) => <List.Icon {...p} icon={it.icon} color={colors.primary} />}
                right={() => (
                  <Switch value={on[it.key]} onValueChange={(v) => setOn((s) => ({ ...s, [it.key]: v }))} accessibilityLabel={it.title} />
                )}
              />
            </View>
          ))}
        </Group>
      ))}
    </SubScreen>
  );
}
