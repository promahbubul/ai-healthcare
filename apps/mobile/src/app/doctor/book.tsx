import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Avatar, Button, Chip, HelperText, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { Group, SubScreen } from '@/components/sub-screen';
import { VideoEmailField } from '@/components/video/video-email';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  appointmentsStore,
  bookingDays,
  dayLabel,
  feeFor,
  formatDate,
  formatTime,
  relativeDay,
  sessionsFor,
  useAppointments,
  type Session,
} from '@/lib/appointments-store';
import { useCurrentUser } from '@/lib/auth-store';
import { useDoctor, useDoctorSessions } from '@/lib/doctors-store';
import { useFamily } from '@/lib/family-store';
import { normalizeEmail, videoEmailError } from '@/lib/video';
import { radius, spacing } from '@/theme';

const REASON_MAX = 300;

/**
 * Booking: pick a date, then one of the doctor's sessions that day (clinic or
 * online, as the doctor set it). The patient gets the next serial; everyone
 * waits from the start of the session and the doctor sees them in order.
 */
export default function BookScreen() {
  const { colors } = useAppTheme();
  // session + day: a session tapped on the doctor's profile; reschedule: move this appointment
  const params = useLocalSearchParams<{ id: string; session?: string; day?: string; reschedule?: string }>();
  const original = params.reschedule ? appointmentsStore.get().appointments.find((a) => a.id === params.reschedule) : undefined;
  const { doctor, loading: doctorLoading } = useDoctor(params.id);
  const { appointments } = useAppointments();
  const sessionsState = useDoctorSessions(params.id);
  const { members: familyMembers } = useFamily();
  const me = useCurrentUser();

  const days = useMemo(() => bookingDays(), []);
  // only sessions of the same kind when moving a booking
  const sessionsOn = (d: string) =>
    doctor ? sessionsFor(doctor.id, d, new Date(), original?.id).filter((s) => !original || s.type === original.type) : [];
  const firstOpenDay = () => days.find((d) => sessionsOn(d).some((s) => !s.closed && !s.mine)) ?? days[0];
  const [day, setDay] = useState(() => {
    if (params.day) return params.day;
    if (!doctor) return days[0];
    return firstOpenDay();
  });
  // real API: the sessions arrive after the screen opens; start on the first day with places, unless the patient chose one
  const dayChosen = useRef(!!params.day);
  useEffect(() => {
    if (!dayChosen.current && sessionsState.version) setDay(firstOpenDay());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionsState.version]);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(params.session ?? null);
  const [forWhom, setForWhom] = useState('self');
  const [reason, setReason] = useState('');
  const [videoEmail, setVideoEmail] = useState(() => original?.videoEmail ?? appointmentsStore.lastVideoEmail());
  const [emailTried, setEmailTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  // re-read after any booking (appointments changes)
  const sessions = useMemo(
    () => sessionsOn(day),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doctor, day, appointments, sessionsState.version],
  );
  const session = sessions.find((s) => s.id === picked) ?? null;
  const sameSession = !!original && !!session && session.startsAt === original.startsAt;
  const bookable = !!session && !session.closed && !session.mine && !sameSession;
  const video = session?.type === 'video';

  if (!doctor) {
    if (doctorLoading) {
      return (
        <SubScreen>
          <ActivityIndicator style={styles.loading} />
        </SubScreen>
      );
    }
    return (
      <SubScreen>
        <Text variant="titleMedium">Doctor not found</Text>
        <Button mode="contained" onPress={() => router.back()}>
          Go back
        </Button>
      </SubScreen>
    );
  }

  // every session that day is full (not just over): say so and offer the next date with places
  const dayFull = sessions.length > 0 && sessions.every((s) => s.closed === 'full' || s.mine || s.closed === 'ended') && sessions.some((s) => s.closed === 'full');
  const nextFreeDay = days.find((d) => d > day && sessionsOn(d).some((s) => !s.closed && !s.mine)) ?? null;
  const dayName = (d: string) => {
    const r = relativeDay(`${d}T06:00:00Z`);
    return r === 'Today' || r === 'Tomorrow' ? r.toLowerCase() : r;
  };

  const pickDay = (d: string) => {
    dayChosen.current = true;
    setDay(d);
    setError(null);
    // keep the same weekly session if it is held on the new day too
    if (!sessionsOn(d).some((s) => s.id === picked)) setPicked(null);
  };

  const confirm = () => {
    if (!session) {
      setError('Choose a session first.');
      return;
    }
    if (original) {
      setBusy(true);
      void appointmentsStore.reschedule(original.id, { sessionId: session.id, day }).then((moved) => {
        setBusy(false);
        if (typeof moved === 'string') setError(moved);
        else router.back();
      });
      return;
    }
    if (video && videoEmailError(videoEmail)) {
      setEmailTried(true);
      setSnack('Add the Google account email for the video call.');
      return;
    }
    const member = familyMembers.find((m) => m.id === forWhom);
    setBusy(true);
    void appointmentsStore
      .book({
        sessionId: session.id,
        day,
        reason,
        patientName: member ? member.name : me.fullName,
        ...(member ? { familyMemberId: member.id } : {}),
        videoEmail: video ? normalizeEmail(videoEmail) : undefined,
      })
      .then((result) => {
        setBusy(false);
        if (typeof result === 'string') {
          setError(result);
          return;
        }
        // online visits are paid now; the serial comes with the payment
        if (result.status === 'pending_payment') router.replace({ pathname: '/appointment/pay', params: { id: result.id } });
        else router.replace({ pathname: '/doctor/confirmed', params: { appointmentId: result.id } });
      });
  };

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        <View style={styles.footerWrap}>
          {bookable ? (
            <View style={[styles.bar, { backgroundColor: colors.primaryContainer }]} accessibilityLiveRegion="polite">
              <Icon name="ticket-confirmation-outline" size={16} color={colors.onPrimaryContainer} />
              <Text variant="labelMedium" style={{ color: colors.onPrimaryContainer, flex: 1 }}>
                {formatDate(session.startsAt)} · from {formatTime(session.startsAt)}
              </Text>
              <Text variant="labelLarge" style={[styles.bold, { color: colors.onPrimaryContainer }]}>
                {video && !original ? `Next serial ${session.nextSerial}` : `Serial ${session.nextSerial}`}
              </Text>
            </View>
          ) : null}
          <View style={styles.footer}>
            <View>
              <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
                Fee
              </Text>
              <Text variant="titleMedium" style={styles.bold}>
                {session ? `৳${feeFor(doctor, session.type)}` : '—'}
              </Text>
            </View>
            <Button mode="contained" icon="check" onPress={confirm} disabled={!bookable || busy} loading={busy} style={styles.flex}>
              {original ? 'Move my serial' : video ? 'Continue to pay' : 'Take serial'}
            </Button>
          </View>
        </View>
      }>
      {original ? <Stack.Screen options={{ title: 'Change date' }} /> : null}
      {original ? (
        <View style={[styles.current, { backgroundColor: colors.surfaceVariant }]}>
          <Icon name="calendar-clock" size={18} color={colors.onSurfaceVariant} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
            {original.serial
              ? `Now: serial ${original.serial} on ${formatDate(original.startsAt)} for ${original.patientName}.`
              : `Now: ${formatDate(original.startsAt)}, ${formatTime(original.startsAt)} for ${original.patientName}.`}{' '}
            Pick another {original.type === 'video' ? 'online' : 'clinic'} session; you get a new serial at the end of its queue.
          </Text>
        </View>
      ) : null}

      {/* doctor summary */}
      <View style={styles.doctorRow}>
        <Avatar.Text size={48} label={doctor.initials} style={{ backgroundColor: colors.primaryContainer }} color={colors.onPrimaryContainer} />
        <View style={styles.flex}>
          <Text variant="titleMedium" style={styles.bold}>
            {doctor.name}
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            {doctor.specialty} · {doctor.hospital}
          </Text>
        </View>
      </View>

      <Step n={1} title="Choose a date">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.days}>
          {days.map((d, i) => {
            const label = dayLabel(d, i);
            const list = sessionsOn(d);
            const open = list.filter((s) => !s.closed);
            const left = open.reduce((n, s) => n + s.left, 0);
            const note = !list.length ? 'Off' : !open.length ? (list.every((s) => s.closed === 'ended') ? 'Over' : 'Full') : `${left} left`;
            const kinds = [...new Set(list.map((s) => s.type))];
            const active = d === day;
            const fg = active ? colors.onPrimary : colors.onSurfaceVariant;
            return (
              <Pressable
                key={d}
                onPress={() => pickDay(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${label.weekday} ${label.day} ${label.month}: ${list.length ? `${kinds.map((k) => (k === 'video' ? 'online' : 'clinic')).join(' and ')}, ${note}` : 'no sessions'}`}
                style={[
                  styles.day,
                  active
                    ? { backgroundColor: colors.primary, borderColor: colors.primary }
                    : { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
                ]}>
                <Text variant="labelSmall" style={{ color: fg }}>
                  {label.weekday}
                </Text>
                <Text variant="titleLarge" style={[styles.bold, { color: active ? colors.onPrimary : colors.onSurface }]}>
                  {label.day}
                </Text>
                <View style={styles.kinds}>
                  {kinds.map((k) => (
                    <Icon key={k} name={k === 'video' ? 'video-outline' : 'hospital-building'} size={12} color={fg} />
                  ))}
                </View>
                <Text variant="labelSmall" style={{ color: active ? colors.onPrimary : open.length ? colors.primary : colors.onSurfaceVariant }}>
                  {note}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Step>

      <Step n={2} title="Choose a session" hint="Bangladesh time (GMT+6)">
        {dayFull ? (
          <View style={[styles.full, { backgroundColor: colors.errorContainer }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
            <View style={styles.fullRow}>
              <Icon name="calendar-alert" size={22} color={colors.onErrorContainer} />
              <Text variant="titleSmall" style={[styles.bold, styles.flex, { color: colors.onErrorContainer }]}>
                Bookings for {dayName(day)} are full. Please book another date.
              </Text>
            </View>
            {nextFreeDay ? (
              <Button mode="contained" icon="calendar-arrow-right" onPress={() => pickDay(nextFreeDay)} style={styles.left}>
                {`Book ${dayName(nextFreeDay)}`}
              </Button>
            ) : (
              <Text variant="bodySmall" style={{ color: colors.onErrorContainer }}>
                This week is full. Please check again later.
              </Text>
            )}
          </View>
        ) : null}
        {sessionsState.loading ? (
          <ActivityIndicator style={styles.loading} />
        ) : sessionsState.error && !sessions.length ? (
          <HelperText type="error" visible style={styles.helper}>
            {sessionsState.error}
          </HelperText>
        ) : sessions.length ? (
          sessions.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              hospital={doctor.hospital}
              fee={feeFor(doctor, s.type)}
              selected={s.id === picked}
              current={!!original && s.startsAt === original.startsAt}
              onPress={() => {
                setPicked(s.id);
                setError(null);
              }}
            />
          ))
        ) : (
          <View style={[styles.empty, { backgroundColor: colors.surfaceVariant }]}>
            <Icon name="calendar-remove-outline" size={28} color={colors.onSurfaceVariant} />
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant, textAlign: 'center' }}>
              {original
                ? `No ${original.type === 'video' ? 'online' : 'clinic'} session on this day. Try another date.`
                : 'The doctor does not see patients on this day. Try another date.'}
            </Text>
          </View>
        )}
        {error ? (
          <HelperText type="error" visible style={styles.helper}>
            {error}
          </HelperText>
        ) : null}
      </Step>

      {session && video && !original ? (
        <Step n={3} title="Google account for the call">
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            The call is on Google Meet. The doctor lets in only this email, so no one else can join.
          </Text>
          <VideoEmailField value={videoEmail} onChange={setVideoEmail} showError={emailTried} />
        </Step>
      ) : null}

      {original ? null : (
        <>
          <Step n={session && video ? 4 : 3} title="Who is this for?">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.days}>
              {[{ id: 'self', name: `Myself (${me.firstName})` }, ...familyMembers.map((m) => ({ id: m.id, name: `${m.name.split(' ')[0]} · ${m.relation}` }))].map(
                (p) => (
                  <Chip
                    key={p.id}
                    mode={forWhom === p.id ? 'flat' : 'outlined'}
                    selected={forWhom === p.id}
                    onPress={() => setForWhom(p.id)}
                    style={forWhom === p.id ? { backgroundColor: colors.primaryContainer } : { backgroundColor: colors.surface }}
                    textStyle={forWhom === p.id ? { color: colors.onPrimaryContainer } : undefined}>
                    {p.name}
                  </Chip>
                ),
              )}
            </ScrollView>
          </Step>

          <Step n={session && video ? 5 : 4} title="Reason for visit" hint="Optional">
            <TextInput
              mode="outlined"
              value={reason}
              onChangeText={(t) => setReason(t.slice(0, REASON_MAX))}
              placeholder="e.g. Follow-up for blood pressure, headache for 3 days"
              multiline
              numberOfLines={3}
              style={styles.reason}
              outlineColor={colors.outlineVariant}
            />
            <HelperText type="info" style={[styles.helper, styles.right]}>
              {`${reason.length}/${REASON_MAX} · Only your doctor sees this`}
            </HelperText>
          </Step>
        </>
      )}

      <Group label="How serials work">
        <View style={styles.policy}>
          <PolicyRow icon="clock-outline" text="No time to pick. Be ready from the start of the session; the doctor sees patients one by one in serial order." />
          <PolicyRow icon="account-group-outline" text="Each session takes a set number of patients. When it is full, choose another date or session." />
          <PolicyRow icon="video-outline" text="Online: on the day the app shows which serial is being seen; your Join button turns on when the doctor calls you." />
          <PolicyRow icon="cash" text="Online: pay in the app when you book (bKash, Nagad, Rocket or card); your serial is given once paid. Clinic: pay at the clinic." />
          <PolicyRow icon="calendar-refresh" text="Free change of date or cancel up to 60 minutes before the session starts. A paid online visit is refunded in full." />
        </View>
      </Group>
    </SubScreen>
  );
}

/** one session on the chosen day: kind, hours, places left and the serial you would get */
function SessionCard({
  session: s,
  hospital,
  fee,
  selected,
  current,
  onPress,
}: {
  session: Session;
  hospital: string;
  fee: number;
  selected: boolean;
  current: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const online = s.type === 'video';
  const blocked = !!s.closed || s.mine || current;
  const status = current
    ? 'Your serial is in this session'
    : s.mine
      ? 'You already have a serial here'
      : s.closed === 'ended'
        ? 'Over for today'
        : s.closed === 'full'
          ? `Full · all ${s.max} serials taken`
          : `${s.left} of ${s.max} places left`;
  const fg = selected ? colors.onPrimaryContainer : colors.onSurface;
  const sub = selected ? colors.onPrimaryContainer : colors.onSurfaceVariant;
  return (
    <Pressable
      onPress={onPress}
      disabled={blocked}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: blocked }}
      accessibilityLabel={`${online ? 'Online' : 'Clinic'} session ${formatTime(s.startsAt)} to ${formatTime(s.endsAt)}. ${status}.${blocked ? '' : ` You get serial ${s.nextSerial}.`}`}
      style={[
        styles.session,
        {
          backgroundColor: selected ? colors.primaryContainer : colors.surface,
          borderColor: selected ? colors.primary : colors.outlineVariant,
          opacity: blocked ? 0.55 : 1,
        },
      ]}>
      <View style={[styles.sessionIcon, { backgroundColor: selected ? colors.surface : colors.primaryContainer }]}>
        <Icon name={online ? 'video-outline' : 'hospital-building'} size={22} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <Text variant="titleSmall" style={[styles.bold, { color: fg }]}>
          {online ? 'Online · Google Meet' : `Clinic · ${hospital}`}
        </Text>
        <Text variant="bodyMedium" style={{ color: fg }}>
          {formatTime(s.startsAt)} – {formatTime(s.endsAt)} · ৳{fee}
        </Text>
        <Text variant="bodySmall" style={{ color: s.closed || s.mine ? colors.error : sub }}>
          {status}
        </Text>
      </View>
      {blocked ? null : (
        <View style={styles.serialNum} accessibilityElementsHidden importantForAccessibility="no">
          <Text variant="labelSmall" style={{ color: sub }}>
            You get
          </Text>
          <Text variant="titleLarge" style={[styles.bold, { color: colors.primary }]}>
            #{s.nextSerial}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.step}>
      <View style={styles.stepHead}>
        <View style={[styles.stepNum, { backgroundColor: colors.primaryContainer }]}>
          <Text variant="labelMedium" style={[styles.bold, { color: colors.onPrimaryContainer }]}>
            {n}
          </Text>
        </View>
        <Text variant="titleMedium" style={[styles.bold, styles.flex]} accessibilityRole="header">
          {title}
        </Text>
        {hint ? (
          <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
            {hint}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function PolicyRow({ icon, text }: { icon: React.ComponentProps<typeof Icon>['name']; text: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.policyRow}>
      <Icon name={icon} size={18} color={colors.primary} />
      <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  doctorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  step: { gap: spacing.md },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepNum: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  helper: { paddingHorizontal: 0, marginTop: -spacing.sm },
  right: { textAlign: 'right' },
  bleed: { marginHorizontal: -spacing.lg },
  days: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  day: {
    width: 64,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 2,
  },
  kinds: { flexDirection: 'row', gap: 2, height: 12 },
  session: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  sessionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  serialNum: { alignItems: 'center' },
  full: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.md },
  fullRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  left: { alignSelf: 'flex-start' },
  empty: { alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderRadius: radius.md },
  reason: { minHeight: 88 },
  policy: { padding: spacing.lg, gap: spacing.md },
  policyRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  footerWrap: { gap: spacing.sm },
  current: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, alignItems: 'flex-start' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
});
