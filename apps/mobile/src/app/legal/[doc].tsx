import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/hooks/use-app-theme';
import { LEGAL_DOCS, LEGAL_UPDATED, TERMS_VERSION, isLegalDocId } from '@/lib/legal';
import { spacing } from '@/theme';

/**
 * Full Terms of Service (/legal/terms) or Privacy Policy (/legal/privacy).
 * Open to everyone, signed in or not: register and login link here.
 */
export default function LegalScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { doc: param } = useLocalSearchParams<{ doc: string }>();
  const doc = LEGAL_DOCS[isLegalDocId(param) ? param : 'terms'];

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: doc.title,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.onSurface,
          headerTitleStyle: { fontWeight: '600' },
          headerShadowVisible: false,
        }}
      />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
          Version {TERMS_VERSION} · Last updated {LEGAL_UPDATED}
        </Text>
        {doc.intro.map((p) => (
          <Text key={p} variant="bodyMedium" style={styles.para}>
            {p}
          </Text>
        ))}
        {doc.sections.map((s) => (
          <View key={s.heading} style={styles.section}>
            <Text variant="titleMedium" style={styles.heading} accessibilityRole="header">
              {s.heading}
            </Text>
            {s.body?.map((p) => (
              <Text key={p} variant="bodyMedium" style={styles.para}>
                {p}
              </Text>
            ))}
            {s.bullets?.map((b) => (
              <View key={b} style={styles.bullet}>
                <Text variant="bodyMedium" style={[styles.dot, { color: colors.primary }]}>
                  •
                </Text>
                <Text variant="bodyMedium" style={[styles.flex, styles.para]}>
                  {b}
                </Text>
              </View>
            ))}
            {s.after?.map((p) => (
              <Text key={p} variant="bodyMedium" style={styles.para}>
                {p}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  section: { gap: spacing.sm, marginTop: spacing.sm },
  heading: { fontWeight: '700' },
  para: { lineHeight: 22 },
  bullet: { flexDirection: 'row', gap: spacing.sm, paddingLeft: spacing.xs },
  dot: { lineHeight: 22, fontWeight: '700' },
});
