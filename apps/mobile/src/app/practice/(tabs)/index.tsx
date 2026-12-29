import { router, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar, Button, Card, Divider, ProgressBar, Text } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { AppointmentRow } from '@/components/practice/appointment-row';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/request-state';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { StatusPill } from '@/components/status-pill';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
import type { AvailabilityRule, DoctorAppointment, MyDoctorProfile } from '@/lib/api/practice-types';
import { dhakaDay, dhakaTime, formatDate, formatTime } from '@/lib/appointments-store';
import { APPT_STATUS, inSession, patientLine, sessionHref, to12h, todayInDhaka, typeLabel, useMyPractice, useOnFocus, VERIFICATION } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

/** Doctor home: who is waiting now, today's list, and requests to confirm. */
export default function TodayScreen() {
  const { colors } = useAppTheme();
  const profile = useMyPractice();
  const verified = profile.data?.verificationStatus === 'APPROVED';

  return (
    <Screen>
      <Header profile={profile.data} />
      {profile.loading && !profile.data ? <LoadingState label="Loading…" /> : null}
      {profile.error ? <ErrorNotice message={profile.error} onRetry={() => void profile.run()} /> : null}
      {profile.data && !verified ? <VerificationCard profile={profile.data} /> : null}
      {verified ? <TodayBoard /> : null}
      <Text variant="bodySmall" style={[styles.center, { color: colors.onSurfaceVariant }]}>
        Times are Bangladesh time
      </Text>
    </Screen>
  );
}

function Header({ profile }: { profile: MyDoctorProfile | null }) {
  const { colors } = useAppTheme();
  const name = profile?.fullName ?? 'Doctor';
  const initials = name
    .replace(/^Dr\.?\s*/i, '')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <View style={styles.header}>
      <Avatar.Text size={44} label={initials || 'D'} style={{ backgroundColor: colors.primaryContainer }} color={colors.onPrimaryContainer} />
      <View style={styles.flex}>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {formatDate(new Date().toISOString())}
        </Text>
        <Text variant="titleLarge" style={styles.bold}>
          {name}
        </Text>
      </View>
    </View>
  );
}

function VerificationCard({ profile }: { profile: MyDoctorProfile }) {
  const { colors } = useAppTheme();
  const v = VERIFICATION[profile.verificationStatus];
  const text = {
    NOT_SUBMITTED: 'Send your BMDC registration and practice details. Patients can find and book you once an admin verifies them.',
    PENDING: 'An admin is checking your BMDC registration. This usually takes 1–2 working days. You can set your availability meanwhile.',
    REJECTED: 'Your application needs changes. Read the note from the reviewer and send it again.',
    APPROVED: '',
  }[profile.verificationStatus];
  return (
    <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
      <Card.Content style={styles.gap}>
        <View style={styles.rowBetween}>
          <Text variant="titleMedium" style={styles.bold}>
            Account verification
          </Text>
          <StatusPill tone={v.tone} label={v.label} icon={v.icon} />
        </View>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {text}
        </Text>
        {profile.latestVerification?.reviewNotes ? (
          <View style={[styles.note, { backgroundColor: colors.surfaceVariant }]}>
            <Text variant="bodySmall">Reviewer: {profile.latestVerification.reviewNotes}</Text>
          </View>
        ) : null}
        <View style={styles.actions}>
          <Button mode="contained" onPress={() => router.push('/practice/verification' as Href)}>
            {profile.verificationStatus === 'PENDING' ? 'View application' : profile.verificationStatus === 'REJECTED' ? 'Fix and resend' : 'Start verification'}
          </Button>
          <Button mode="outlined" onPress={() => router.push('/practice/availability' as Href)}>
            Availability
          </Button>
        </View>
      </Card.Content>
    </Card>
  );
}

function TodayBoard() {
  const { colors } = useAppTheme();
  const list = useRequest(practiceApi.appointments);
  // all of today's bookings, seen ones too, to count how full each session is
  const dayList = useRequest(practiceApi.appointments);
  const schedule = useRequest(practiceApi.availability);
  const { run } = list;
  const { run: runDay } = dayList;
  const { run: runSchedule } = schedule;
  const load = useCallback(() => {
    void runDay({ date: todayInDhaka() });
    void runSchedule();
    return run({ scope: 'upcoming' });
  }, [run, runDay, runSchedule]);
  useOnFocus(load);

  const all = list.data?.items ?? [];
  const today = todayInDhaka();
  const todays = all.filter((a) => dhakaDay(new Date(a.startsAt)) === today && a.status !== 'CANCELLED');
  // someone being seen, else someone waiting whose session has not ended yet
  const nowIso = new Date().toISOString();
  const now = all.find((a) => a.status === 'IN_PROGRESS') ?? todays.find((a) => a.status === 'CHECKED_IN' && new Date(a.endsAt).toISOString() > nowIso);
  const requests = all.filter((a) => a.status === 'REQUESTED');
  const waiting = todays.filter((a) => a.status === 'CHECKED_IN').length;
  const left = todays.filter((a) => a.status !== 'COMPLETED' && a.status !== 'NO_SHOW');
  const remaining = left.length;
  const leftClinic = left.filter((a) => a.type === 'IN_PERSON').length;
  const leftOnline = left.length - leftClinic;

  if (list.loading && !list.data) return <LoadingState label="Loading today’s appointments…" />;
  if (list.error) return <ErrorNotice message={list.error} onRetry={() => void load()} />;

  return (
    <>
      <View style={styles.stats}>
        <Stat icon="calendar-today" value={remaining} label="Left today" />
        <Stat icon="account-clock" value={waiting} label="Waiting" />
        <SplitStat clinic={leftClinic} online={leftOnline} />
      </View>

      {schedule.data && dayList.data ? <SessionsCard rules={schedule.data.rules} today={today} bookings={dayList.data.items} /> : null}

      {schedule.data && dayList.data
        ? liveSessions(schedule.data.rules, today, dayList.data.items)
            .filter((x) => !(now?.status === 'IN_PROGRESS' && inSession(now, x.startsAt, x.type)))
            .map((x) => <LiveSessionCard key={x.startsAt + x.type} session={x} />)
        : null}

      {now ? <NowCard appointment={now} booked={(dayList.data?.items ?? []).filter((a) => a.status !== 'CANCELLED' && inSession(a, now.startsAt, now.type)).length} /> : null}

      <View>
        <SectionHeader title={`Today (${todays.length})`} actionLabel="All" onAction={() => router.push('/practice/appointments' as Href)} />
        {todays.length ? (
          <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
            {todays.map((a, i) => (
              <View key={a.id}>
                {i ? <Divider /> : null}
                <AppointmentRow appointment={a} />
              </View>
            ))}
          </Card>
        ) : (
          <EmptyState icon="calendar-blank-outline" title="No appointments today" body="New bookings show up here." />
        )}
      </View>

      {requests.length ? (
        <View>
          <SectionHeader title="Needs your confirmation" />
          <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
            {requests.map((a, i) => (
              <View key={a.id}>
                {i ? <Divider /> : null}
                <AppointmentRow appointment={a} withDate />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <View style={styles.actions}>
        <Button mode="outlined" icon="calendar-clock" onPress={() => router.push('/practice/availability' as Href)}>
          Availability
        </Button>
        <Button mode="outlined" icon="account-group-outline" onPress={() => router.push('/practice/patients' as Href)}>
          Patients
        </Button>
      </View>
    </>
  );
}

function NowCard({ appointment: a, booked }: { appointment: DoctorAppointment; booked: number }) {
  const { colors } = useAppTheme();
  const inProgress = a.status === 'IN_PROGRESS';
  const status = APPT_STATUS[a.status];
  const online = a.type === 'ONLINE';
  return (
    <Card mode="contained" style={{ backgroundColor: colors.primaryContainer }}>
      <Card.Content style={styles.gap}>
        <View style={styles.rowBetween}>
          <Text variant="labelLarge" style={{ color: colors.onPrimaryContainer }}>
            {inProgress ? 'IN CONSULTATION' : 'PATIENT IS WAITING'}
          </Text>
          <StatusPill tone={status.tone} label={status.label} icon={status.icon} />
        </View>
        {/* the session this patient is in: its hours and how many booked it */}
        <View style={[styles.sessionLine, { backgroundColor: colors.surface }]}>
          <Icon name={online ? 'video-outline' : 'hospital-building'} size={18} color={colors.primary} />
          <Text variant="bodyMedium" style={[styles.flex, styles.bold]}>
            {online ? 'Online' : 'Clinic'} · {formatTime(a.startsAt)} – {formatTime(a.endsAt)}
          </Text>
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {booked} {booked === 1 ? 'patient' : 'patients'} booked
          </Text>
        </View>
        <Text variant="titleLarge" style={[styles.bold, { color: colors.onPrimaryContainer }]}>
          {a.serial ? `#${a.serial} · ` : ''}
          {a.patient.fullName}
        </Text>
        <Text variant="bodyMedium" style={{ color: colors.onPrimaryContainer }}>
          {[patientLine(a.patient), typeLabel(a.type)].filter(Boolean).join(' · ')}
        </Text>
        {a.reason ? (
          <Text variant="bodyMedium" style={{ color: colors.onPrimaryContainer }}>
            “{a.reason}”
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button mode="contained" icon={inProgress ? 'stethoscope' : 'play'} onPress={() => router.push(`/practice/appointment/${a.id}` as Href)}>
            {inProgress ? 'Open consultation' : 'Open and start'}
          </Button>
          <Button mode="outlined" icon="format-list-numbered" onPress={() => router.push(sessionHref(a.startsAt, a.type) as Href)}>
            {online ? 'Patient list · call next' : 'Patient list'}
          </Button>
        </View>
        <Text variant="bodySmall" style={{ color: colors.onPrimaryContainer }}>
          {online
            ? 'In the list, send the Meet link to each patient by serial, and press Complete when done.'
            : 'In the list, call patients in by serial and press Complete when done.'}
        </Text>
      </Card.Content>
    </Card>
  );
}

type LiveSession = { startsAt: string; type: 'IN_PERSON' | 'ONLINE'; startTime: string; endTime: string; max: number; upcoming: boolean; rows: DoctorAppointment[] };

/** today's sessions running right now, then the next one still to start today, with their bookings by serial */
function liveSessions(rules: AvailabilityRule[], today: string, bookings: DoctorAppointment[]): LiveSession[] {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const nowIso = new Date().toISOString();
  const at = (t: string) => dhakaTime(today, Number(t.slice(0, 2)), Number(t.slice(3, 5)));
  const todays = rules.filter((r) => r.weekday === weekday).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const live = todays.filter((r) => at(r.startTime) <= nowIso && nowIso < at(r.endTime));
  const next = todays.find((r) => at(r.startTime) > nowIso);
  return [...live, ...(next ? [next] : [])]
    .map((r) => {
      const type = r.type ?? 'IN_PERSON';
      const startsAt = at(r.startTime);
      const rows = bookings
        .filter((a) => a.status !== 'CANCELLED' && inSession(a, startsAt, type))
        .sort((x, y) => (x.serial ?? 999) - (y.serial ?? 999));
      return { startsAt, type, startTime: r.startTime, endTime: r.endTime, max: r.maxPatients ?? 30, upcoming: startsAt > nowIso, rows };
    });
}

/** the session going on now: how far the queue has got and who to call next */
function LiveSessionCard({ session: s }: { session: LiveSession }) {
  const { colors } = useAppTheme();
  const online = s.type === 'ONLINE';
  const seen = s.rows.filter((a) => a.status === 'COMPLETED').length;
  const waitingRows = s.rows.filter((a) => a.status === 'CONFIRMED' || a.status === 'CHECKED_IN');
  const next = waitingRows[0];
  const open = () => router.push(sessionHref(s.startsAt, s.type) as Href);
  if (s.upcoming) {
    return (
      <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
        <Card.Content style={styles.gap}>
          <View style={styles.rowBetween}>
            <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
              {online ? 'NEXT SESSION · ONLINE' : 'NEXT SESSION · CLINIC'}
            </Text>
            <StatusPill tone="neutral" label={`Starts in ${startsIn(s.startsAt)}`} icon="clock-outline" />
          </View>
          <View style={[styles.sessionLine, { backgroundColor: colors.surfaceVariant }]}>
            <Icon name={online ? 'video-outline' : 'hospital-building'} size={18} color={colors.primary} />
            <Text variant="bodyMedium" style={[styles.flex, styles.bold]}>
              {online ? 'Online' : 'Clinic'} · {to12h(s.startTime)} – {to12h(s.endTime)}
            </Text>
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              {s.rows.length}/{s.max} booked
            </Text>
          </View>
          {next ? (
            <Text variant="bodyMedium">
              First: <Text style={styles.bold}>#{next.serial ?? '–'} · {next.patient.fullName}</Text>
              {waitingRows.length > 1 ? ` and ${waitingRows.length - 1} more` : ''}
            </Text>
          ) : (
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              No one has booked this session yet. {s.max} places open.
            </Text>
          )}
          <View style={styles.actions}>
            <Button mode="outlined" icon="format-list-numbered" onPress={open}>
              Patient list
            </Button>
          </View>
        </Card.Content>
      </Card>
    );
  }
  return (
    <Card mode="contained" style={{ backgroundColor: colors.primaryContainer }}>
      <Card.Content style={styles.gap}>
        <View style={styles.rowBetween}>
          <Text variant="labelLarge" style={{ color: colors.onPrimaryContainer }}>
            {online ? 'ONLINE SESSION NOW' : 'CLINIC SESSION NOW'}
          </Text>
          <StatusPill tone="good" label="Running" icon={online ? 'video-outline' : 'hospital-building'} />
        </View>
        <View style={[styles.sessionLine, { backgroundColor: colors.surface }]}>
          <Icon name={online ? 'video-outline' : 'hospital-building'} size={18} color={colors.primary} />
          <Text variant="bodyMedium" style={[styles.flex, styles.bold]}>
            {online ? 'Online' : 'Clinic'} · {to12h(s.startTime)} – {to12h(s.endTime)}
          </Text>
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {s.rows.length} booked
          </Text>
        </View>
        <View style={styles.liveCounts}>
          <LiveCount label="Seen" value={seen} />
          <LiveCount label="Waiting" value={waitingRows.length} />
        </View>
        {next ? (
          <>
            <Text variant="labelMedium" style={{ color: colors.onPrimaryContainer }}>
              NEXT
            </Text>
            <Text variant="titleLarge" style={[styles.bold, { color: colors.onPrimaryContainer }]}>
              #{next.serial ?? '–'} · {next.patient.fullName}
            </Text>
            {next.reason ? (
              <Text variant="bodyMedium" style={{ color: colors.onPrimaryContainer }}>
                “{next.reason}”
              </Text>
            ) : null}
          </>
        ) : (
          <Text variant="bodyMedium" style={{ color: colors.onPrimaryContainer }}>
            {s.rows.length ? 'Everyone booked in this session has been seen.' : 'No one has booked this session yet.'}
          </Text>
        )}
        <View style={styles.actions}>
          <Button mode={next ? 'contained' : 'outlined'} icon={next ? (online ? 'send' : 'account-arrow-right-outline') : 'format-list-numbered'} onPress={open}>
            {next ? (online ? 'Call next · send link' : 'Call next patient') : 'Patient list'}
          </Button>
        </View>
      </Card.Content>
    </Card>
  );
}

/** "2h 5m", "40m" until a time */
function startsIn(iso: string) {
  const min = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60_000));
  const h = Math.floor(min / 60);
  return h ? `${h}h ${min % 60}m` : `${min}m`;
}

function LiveCount({ label, value }: { label: string; value: number }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.liveCount, { backgroundColor: colors.surface }]}>
      <Text variant="titleMedium" style={styles.bold}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
}

/** today's patients still to see, by kind */
function SplitStat({ clinic, online }: { clinic: number; online: number }) {
  const { colors } = useAppTheme();
  const line = (icon: IconName, n: number, label: string) => (
    <View style={styles.splitRow} accessibilityLabel={`${label}: ${n}`}>
      <Icon name={icon} size={16} color={colors.primary} />
      <Text variant="titleMedium" style={styles.bold}>
        {n}
      </Text>
      <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
  return (
    <View style={[styles.stat, styles.split, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
      {line('hospital-building', clinic, 'Clinic')}
      {line('video-outline', online, 'Online')}
    </View>
  );
}

/** today's sessions with how many patients each has booked, e.g. "Clinic · 5:00 PM – 9:00 PM · 18/30 booked" */
function SessionsCard({ rules, today, bookings }: { rules: AvailabilityRule[]; today: string; bookings: DoctorAppointment[] }) {
  const { colors } = useAppTheme();
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const active = bookings.filter((a) => a.status !== 'CANCELLED');
  const sessions = rules
    .filter((r) => r.weekday === weekday)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((r) => {
      const at = (t: string) => dhakaTime(today, Number(t.slice(0, 2)), Number(t.slice(3, 5)));
      const start = at(r.startTime);
      const end = at(r.endTime);
      const booked = active.filter((a) => a.startsAt >= start && a.startsAt < end).length;
      return { ...r, booked, max: r.maxPatients ?? 30 };
    });
  const inside = sessions.reduce((n, s) => n + s.booked, 0);
  const outside = active.length - inside;

  return (
    <View>
      <SectionHeader title="Today's sessions" actionLabel="Edit" onAction={() => router.push('/practice/availability' as Href)} />
      <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
        {sessions.length ? (
          sessions.map((s, i) => {
            const online = s.type === 'ONLINE';
            const full = s.booked >= s.max;
            return (
              <View key={`${s.startTime}-${i}`}>
                {i ? <Divider /> : null}
                <Pressable
                  onPress={() => router.push(sessionHref(dhakaTime(today, Number(s.startTime.slice(0, 2)), Number(s.startTime.slice(3, 5))), s.type ?? 'IN_PERSON') as Href)}
                  accessibilityRole="button"
                  style={styles.session}
                  accessibilityLabel={`${online ? 'Online' : 'Clinic'} ${to12h(s.startTime)} to ${to12h(s.endTime)}: ${s.booked} of ${s.max} booked${full ? ', full' : ''}`}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.splitRow, styles.flex]}>
                      <Icon name={online ? 'video-outline' : 'hospital-building'} size={18} color={colors.primary} />
                      <Text variant="titleSmall" style={[styles.bold, styles.flex]}>
                        {online ? 'Online' : 'Clinic'} · {to12h(s.startTime)} – {to12h(s.endTime)}
                      </Text>
                    </View>
                    {full ? (
                      <StatusPill tone="critical" label="Full" />
                    ) : (
                      <Text variant="titleSmall" style={styles.bold}>
                        {s.booked}/{s.max} booked
                      </Text>
                    )}
                  </View>
                  <ProgressBar
                    progress={Math.min(1, s.booked / s.max)}
                    color={full ? colors.error : colors.primary}
                    style={[styles.bar, { backgroundColor: colors.surfaceVariant }]}
                  />
                  <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                    {full ? `All ${s.max} places taken. New patients are told to book another date.` : `${s.max - s.booked} places left`}
                    {s.booked ? ' · Tap to see the patients' : ''}
                  </Text>
                </Pressable>
              </View>
            );
          })
        ) : (
          <View style={styles.session}>
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              No sessions today. Patients cannot book today.
            </Text>
          </View>
        )}
        {outside > 0 ? (
          <>
            <Divider />
            <View style={styles.session}>
              <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                {outside} {outside === 1 ? 'booking is' : 'bookings are'} outside today's sessions (booked at a set time).
              </Text>
            </View>
          </>
        ) : null}
      </Card>
    </View>
  );
}

function Stat({ icon, value, label, warn }: { icon: IconName; value: number; label: string; warn?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.stat, { backgroundColor: warn ? colors.warningContainer : colors.surface, borderColor: colors.outlineVariant }]}>
      <Icon name={icon} size={20} color={warn ? colors.onWarning : colors.primary} />
      <Text variant="headlineSmall" style={styles.bold}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  center: { textAlign: 'center' },
  gap: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { padding: spacing.md, borderRadius: radius.md },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.md, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  split: { alignItems: 'flex-start', paddingHorizontal: spacing.md, justifyContent: 'center' },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  session: { padding: spacing.md, gap: spacing.sm },
  liveCounts: { flexDirection: 'row', gap: spacing.sm },
  liveCount: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md },
  sessionLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md },
  bar: { height: 6, borderRadius: 3 },
});
