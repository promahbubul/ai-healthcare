import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { useAppTheme } from '@/hooks/use-app-theme';

/** Doctor bottom tabs (readme §12, Doctor): Today, Appointments, Patients, Profile. */
const tabs: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', title: 'Today', icon: 'view-dashboard-outline', iconActive: 'view-dashboard' },
  { name: 'appointments', title: 'Appointments', icon: 'calendar-month-outline', iconActive: 'calendar-month' },
  { name: 'patients', title: 'Patients', icon: 'account-group-outline', iconActive: 'account-group' },
  { name: 'profile', title: 'Profile', icon: 'account-circle-outline', iconActive: 'account-circle' },
];

export default function PracticeTabsLayout() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.outlineVariant,
          height: 64 + insets.bottom,
          paddingTop: 4,
          paddingBottom: insets.bottom + 4,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
      }}>
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused, size }) => (
              <Icon name={focused ? t.iconActive : t.icon} color={String(color)} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
