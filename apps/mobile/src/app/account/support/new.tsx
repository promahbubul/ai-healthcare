import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, TextInput } from 'react-native-paper';

import { ChoiceChips } from '@/components/choice-chips';
import { Icon } from '@/components/icon';
import { ErrorNotice } from '@/components/request-state';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/lib/api/endpoints';
import type { TicketCategory } from '@/lib/api/types';
import { useAppConfig } from '@/lib/app-config';
import { formatDate, useAppointments } from '@/lib/appointments-store';
import { getDoctor } from '@/lib/doctors-store';
import {
  BODY_MAX,
  BODY_MIN,
  needsAppointment,
  SUBJECT_MAX,
  SUBJECT_MIN,
  TICKET_CATEGORIES,
} from '@/lib/support';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

const isCategory = (v: unknown): v is TicketCategory => TICKET_CATEGORIES.some((c) => c.value === v);

/** New support request. Optional params: category, appointmentId (e.g. opened from an appointment). */
export default function NewRequestScreen() {
  const { emergencyHotline } = useAppConfig();
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ category?: string; appointmentId?: string }>();
  const { appointments } = useAppointments();

  const [category, setCategory] = useState<TicketCategory | undefined>(isCategory(params.category) ? params.category : undefined);
  const [appointmentId, setAppointmentId] = useState<string | undefined>(params.appointmentId);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [tried, setTried] = useState(false);
  const send = useRequest(api.createTicket);

  // newest first; cancelled ones matter too (refunds)
  const recent = [...appointments].sort((a, b) => b.startsAt.localeCompare(a.startsAt)).slice(0, 6);
  const showAppointments = needsAppointment(category) && recent.length > 0;

  const s = subject.trim();
  const b = body.trim();
  const errors = {
    category: !category ? 'Choose what this is about' : null,
    subject: s.length < SUBJECT_MIN ? 'Write a short title' : null,
    body: b.length < BODY_MIN ? `Tell us a little more (at least ${BODY_MIN} characters)` : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  const submit = async () => {
    setTried(true);
    if (invalid || !category) return;
    const ticket = await send.run({
      category,
      subject: s,
      body: b,
      ...(showAppointments && appointmentId ? { appointmentId } : {}),
    });
    if (ticket) router.replace(`/account/support/${ticket.id}?created=1` as Href);
  };

  return (
    <SubScreen
      footer={
        <Button mode="contained" icon="send" loading={send.loading} disabled={send.loading} onPress={() => void submit()}>
          Send request
        </Button>
      }>
      <View style={[styles.notice, { backgroundColor: colors.criticalContainer }]}>
        <Icon name="alert-octagon" size={20} color={colors.onCritical} />
        <Text variant="bodySmall" style={[styles.flex, { color: colors.onCritical }]}>
          For a medical emergency don’t write here. Call{' '}
          <Text variant="bodySmall" style={styles.link} onPress={() => Linking.openURL(`tel:${emergencyHotline}`)}>
            {emergencyHotline}
          </Text>
          . Health questions are for your doctor.
        </Text>
      </View>

      <View style={styles.field}>
        <Text variant="titleSmall">What is it about?</Text>
        <ChoiceChips
          options={TICKET_CATEGORIES.map((c) => ({ label: c.label, value: c.value }))}
          value={category}
          onChange={setCategory}
        />
        {tried && errors.category ? <HelperText type="error">{errors.category}</HelperText> : null}
      </View>

      {showAppointments ? (
        <View style={styles.field}>
          <Text variant="titleSmall">Which appointment? (optional)</Text>
          <ChoiceChips
            options={recent.map((a) => ({
              value: a.id,
              label: `${getDoctor(a.doctorId)?.name ?? 'Doctor'} · ${formatDate(a.startsAt).replace(/^\w+, /, '')}`,
            }))}
            value={appointmentId}
            onChange={setAppointmentId}
          />
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            Linking it helps us find your booking and payment faster.
          </Text>
        </View>
      ) : null}

      <View style={styles.field}>
        <TextInput
          mode="outlined"
          label="Title"
          placeholder="e.g. Doctor did not join the video call"
          value={subject}
          onChangeText={setSubject}
          maxLength={SUBJECT_MAX}
          error={tried && !!errors.subject}
        />
        {tried && errors.subject ? <HelperText type="error">{errors.subject}</HelperText> : null}
      </View>

      <View style={styles.field}>
        <TextInput
          mode="outlined"
          label="Details"
          placeholder="What happened, and when? Phone model helps for app problems."
          value={body}
          onChangeText={setBody}
          multiline
          numberOfLines={6}
          maxLength={BODY_MAX}
          style={styles.body}
          error={tried && !!errors.body}
        />
        <HelperText type={tried && errors.body ? 'error' : 'info'}>
          {tried && errors.body ? errors.body : `${b.length}/${BODY_MAX}`}
        </HelperText>
      </View>

      <View style={[styles.notice, { backgroundColor: colors.surfaceVariant }]}>
        <Icon name="shield-lock-outline" size={20} color={colors.onSurfaceVariant} />
        <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
          Never share your password or OTP code. Our team will never ask for them.
        </Text>
      </View>

      {send.error ? <ErrorNotice message={send.error} /> : null}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: spacing.sm },
  body: { minHeight: 140 },
  link: { fontWeight: '700', textDecorationLine: 'underline' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
