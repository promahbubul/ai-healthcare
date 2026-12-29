import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/hooks/use-app-theme';
import { spacing } from '@/theme';

type Props = {
  title?: string;
  subtitle?: string;
  /** right side of the large header (e.g. an icon button) */
  headerRight?: ReactNode;
  children: ReactNode;
  /** set false for screens that manage their own scrolling (chat) */
  scroll?: boolean;
  contentContainerStyle?: ScrollViewProps['contentContainerStyle'];
  /** pull to refresh: fetch the screen's data again */
  onRefresh?: () => Promise<unknown>;
};

/** Standard tab screen: safe-area top inset, large title, padded scroll content. */
export function Screen({ title, subtitle, headerRight, children, scroll = true, contentContainerStyle, onRefresh }: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    if (!onRefresh) return;
    setRefreshing(true);
    void onRefresh().finally(() => setRefreshing(false));
  };

  const header = title ? (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text variant="headlineSmall" style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {headerRight}
    </View>
  ) : null;

  if (!scroll) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.fixedHeader}>{header}</View>
        {children}
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.sm },
        contentContainerStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={insets.top} /> : undefined}>
      {header}
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xl },
  fixedHeader: { paddingHorizontal: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: 0 },
  headerText: { flex: 1, gap: spacing.xxs },
  title: { fontWeight: '700' },
});
