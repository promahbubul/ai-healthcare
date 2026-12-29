import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { List, Text } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { DoctorAppointment } from '@/lib/api/practice-types';
import { formatTime } from '@/lib/appointments-store';
import { APPT_STATUS, patientLine, typeIcon, typeLabel, whenLabel } from '@/lib/practice';
import { spacing } from '@/theme';

/** One appointment in a doctor's list. `withDate` shows the day too (lists across days). */
export function AppointmentRow({ appointment: a, withDate }: { appointment: DoctorAppointment; withDate?: boolean }) {
  const { colors } = useAppTheme();
  const status = APPT_STATUS[a.status];
  return (
    <List.Item
      title={a.patient.fullName}
      description={() => (
        <View style={styles.desc}>
          <View style={styles.row}>
            <Icon name={typeIcon(a.type)} size={14} color={colors.onSurfaceVariant} />
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              {[typeLabel(a.type), patientLine(a.patient)].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {a.reason ? (
            <Text variant="bodySmall" numberOfLines={1} style={{ color: colors.onSurfaceVariant }}>
              {a.reason}
            </Text>
          ) : null}
          <StatusPill tone={status.tone} label={status.label} icon={status.icon} />
        </View>
      )}
      left={() => (
        <View style={styles.time}>
          {a.serial && !withDate ? (
            <>
              <Text variant="titleSmall" style={styles.bold}>
                #{a.serial}
              </Text>
              <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
                {formatTime(a.startsAt)}
              </Text>
            </>
          ) : (
            <>
              <Text variant="titleSmall" style={styles.bold}>
                {withDate ? whenLabel(a.startsAt).split(' · ')[0] : formatTime(a.startsAt)}
              </Text>
              {withDate ? (
                <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
                  {a.serial ? `#${a.serial} · ` : ''}
                  {formatTime(a.startsAt)}
                </Text>
              ) : null}
            </>
          )}
        </View>
      )}
      right={(p) => <List.Icon {...p} icon="chevron-right" />}
      onPress={() => router.push(`/practice/appointment/${a.id}` as Href)}
      accessibilityLabel={`${a.patient.fullName}, ${a.serial ? `serial ${a.serial}, ` : ''}${whenLabel(a.startsAt)}, ${status.label}`}
    />
  );
}

const styles = StyleSheet.create({
  bold: { fontWeight: '700' },
  desc: { gap: spacing.xs, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  time: { width: 72, justifyContent: 'center', paddingLeft: spacing.sm },
});
