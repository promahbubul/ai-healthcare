import { StyleSheet, View } from 'react-native';
import { Card, Text, TouchableRipple } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { useAppTheme } from '@/hooks/use-app-theme';
import { radius, spacing } from '@/theme';

/** One row in Medical records: an uploaded file or a prescription from a doctor. */
export function RecordCard({
  icon,
  title,
  subtitle,
  badge,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  /** small status under the subtitle, e.g. "Being checked" */
  badge?: { label: string; icon: IconName; tone: 'neutral' | 'good' | 'warning' };
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
      <TouchableRipple onPress={onPress} borderless style={{ borderRadius: radius.lg }} accessibilityRole="button" accessibilityLabel={`${title}. ${subtitle}`}>
        <View style={styles.row}>
          <View style={[styles.iconBox, { backgroundColor: colors.surfaceVariant }]}>
            <Icon name={icon} size={22} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text variant="titleSmall" numberOfLines={1}>
              {title}
            </Text>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }} numberOfLines={1}>
              {subtitle}
            </Text>
            {badge ? (
              <View style={styles.pill}>
                <StatusPill tone={badge.tone} icon={badge.icon} label={badge.label} />
              </View>
            ) : null}
          </View>
          <Icon name="chevron-right" size={22} color={colors.onSurfaceVariant} />
        </View>
      </TouchableRipple>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  iconBox: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  pill: { marginTop: spacing.xs },
});
