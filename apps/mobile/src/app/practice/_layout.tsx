import { Stack } from 'expo-router';

import { useAppTheme } from '@/hooks/use-app-theme';

/** Doctor side of the app: tabs plus the screens opened from them. */
export default function PracticeLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.onSurface,
        headerTitleStyle: { fontWeight: '600' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="appointment/[id]" options={{ title: 'Consultation' }} />
      <Stack.Screen name="prescription/[appointmentId]" options={{ title: 'Prescription' }} />
      <Stack.Screen name="summary/[appointmentId]" options={{ title: 'After-visit summary' }} />
      <Stack.Screen name="patient/[id]" options={{ title: 'Patient' }} />
      <Stack.Screen name="session" options={{ title: 'Patient list' }} />
      <Stack.Screen name="availability" options={{ title: 'Availability' }} />
      <Stack.Screen name="verification" options={{ title: 'Verification' }} />
      <Stack.Screen name="edit-profile" options={{ title: 'Practice profile' }} />
    </Stack>
  );
}
