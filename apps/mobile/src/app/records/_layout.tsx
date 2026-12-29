import { Stack } from 'expo-router';

import { useAppTheme } from '@/hooks/use-app-theme';

/** A medical record or a prescription, pushed on top of the Records tab. */
export default function RecordsLayout() {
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
      <Stack.Screen name="[id]" options={{ title: 'Record' }} />
      <Stack.Screen name="prescription/[id]" options={{ title: 'Prescription' }} />
      <Stack.Screen name="explain/[id]" options={{ title: 'Report explained' }} />
    </Stack>
  );
}
