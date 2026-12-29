import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Chip, Divider, HelperText, IconButton, List, SegmentedButtons, Text, TextInput } from 'react-native-paper';

import { ErrorNotice, LoadingState } from '@/components/request-state';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
import { MAX_PATIENTS, type AvailabilityRule } from '@/lib/api/practice-types';
import { formatDate } from '@/lib/appointments-store';
import { maskDob } from '@/lib/auth-store';
import { to12h, WEEKDAYS } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { spacing } from '@/theme';

/** maxText: the patients box while typing */
type Rule = Omit<AvailabilityRule, 'id'> & { key: string; maxText: string };
const PATIENT_CHOICES = [20, 25, 30, 40];
const validMax = (t: string) => /^\d+$/.test(t) && Number(t) >= MAX_PATIENTS.min && Number(t) <= MAX_PATIENTS.max;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const k = () => Math.random().toString(36).slice(2);

/** "1730" / "17:30" / "5:30" -> "17:30" while typing */
function maskTime(input: string) {
  const d = input.replace(/\D/g, '').slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

function ruleError(r: Rule, all: Rule[]): string | null {
  if (!HHMM.test(r.startTime) || !HHMM.test(r.endTime)) return 'Use 24-hour time, e.g. 17:00';
  if (toMin(r.endTime) <= toMin(r.startTime)) return 'End must be after start';
  if (toMin(r.endTime) - toMin(r.startTime) < r.slotMinutes) return `At least ${r.slotMinutes} minutes`;
  if (!validMax(r.maxText)) return `Patients: a number from ${MAX_PATIENTS.min} to ${MAX_PATIENTS.max}`;
  const overlap = all.some(
    (o) => o.key !== r.key && o.weekday === r.weekday && HHMM.test(o.startTime) && HHMM.test(o.endTime) && toMin(r.startTime) < toMin(o.endTime) && toMin(o.startTime) < toMin(r.endTime),
  );
  return overlap ? 'Overlaps another session on this day' : null;
}

/** DD/MM/YYYY at 00:00 Dhaka time -> ISO with offset */
function dhakaMidnight(ddmmyyyy: string, addDays = 0): string | null {
  const m = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00+06:00`);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + addDays * 86_400_000).toISOString();
}

export default function AvailabilityScreen() {
  const { colors } = useAppTheme();
  const loaded = useRequest(practiceApi.availability, { auto: [], deps: [] });
  const timeOff = useRequest(practiceApi.timeOff, { auto: [], deps: [] });
  const [rules, setRules] = useState<Rule[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded.data) return;
    setRules(
      loaded.data.rules.map((r) => ({
        weekday: r.weekday,
        startTime: r.startTime,
        endTime: r.endTime,
        slotMinutes: r.slotMinutes,
        type: r.type ?? 'IN_PERSON',
        maxPatients: r.maxPatients ?? MAX_PATIENTS.default,
        maxText: String(r.maxPatients ?? MAX_PATIENTS.default),
        key: k(),
      })),
    );
    setDirty(false);
  }, [loaded.data]);

  const change = (key: string, patch: Partial<Rule>) => {
    setRules((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setDirty(true);
  };
  const addWindow = (weekday: number) => {
    const last = rules.filter((r) => r.weekday === weekday).sort((a, b) => a.endTime.localeCompare(b.endTime)).pop();
    const start = last && HHMM.test(last.endTime) && toMin(last.endTime) <= 21 * 60 ? last.endTime : '17:00';
    const endMin = Math.min(toMin(start) + 3 * 60, 23 * 60 + 59);
    const end = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
    // a new session on the same day is the same kind as the one before it
    const type = last?.type ?? 'IN_PERSON';
    setRules((list) => [
      ...list,
      { key: k(), weekday, startTime: start, endTime: end, slotMinutes: 15, type, maxPatients: MAX_PATIENTS.default, maxText: String(MAX_PATIENTS.default) },
    ]);
    setDirty(true);
  };
  const remove = (key: string) => {
    setRules((list) => list.filter((r) => r.key !== key));
    setDirty(true);
  };

  const errors = Object.fromEntries(rules.map((r) => [r.key, ruleError(r, rules)]));
  const invalid = Object.values(errors).some(Boolean);

  const save = async () => {
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await practiceApi.setAvailability({
        timezone: 'Asia/Dhaka',
        rules: rules.map(({ weekday, startTime, endTime, slotMinutes, type, maxText }) => ({
          weekday,
          startTime,
          endTime,
          slotMinutes,
          type,
          maxPatients: Number(maxText),
        })),
      });
      loaded.setData(saved);
      setSnack('Sessions saved. Patients can book them now.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  if (loaded.loading && !loaded.data) {
    return (
      <SubScreen>
        <LoadingState label="Loading availability…" />
      </SubScreen>
    );
  }

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        <Button mode="contained" icon="content-save-outline" loading={saving} disabled={saving || !dirty || invalid} onPress={() => void save()}>
          Save weekly sessions
        </Button>
      }>
      {loaded.error ? <ErrorNotice message={loaded.error} onRetry={() => void loaded.run()} /> : null}
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        Set when you see patients at the clinic and online (Bangladesh time). Patients pick a date and a session and get a serial; a
        session stops taking bookings when it reaches its number of patients. Existing bookings stay.
      </Text>

      {WEEKDAYS.map((day, weekday) => {
        const windows = rules.filter((r) => r.weekday === weekday).sort((a, b) => a.startTime.localeCompare(b.startTime));
        return (
          <Group key={day} label={day}>
            <View style={styles.pad}>
              {windows.length ? null : (
                <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
                  Off
                </Text>
              )}
              {windows.map((r) => (
                <View key={r.key} style={styles.window}>
                  <View style={styles.row}>
                    <TextInput mode="outlined" dense label="From" value={r.startTime} onChangeText={(t) => change(r.key, { startTime: maskTime(t) })} keyboardType="number-pad" maxLength={5} style={styles.flex} />
                    <TextInput mode="outlined" dense label="To" value={r.endTime} onChangeText={(t) => change(r.key, { endTime: maskTime(t) })} keyboardType="number-pad" maxLength={5} style={styles.flex} />
                    <IconButton icon="trash-can-outline" iconColor={colors.error} accessibilityLabel={`Remove ${day} session`} onPress={() => remove(r.key)} />
                  </View>
                  <SegmentedButtons
                    density="small"
                    value={r.type}
                    onValueChange={(v) => change(r.key, { type: v as Rule['type'] })}
                    buttons={[
                      { value: 'IN_PERSON', label: 'Clinic', icon: 'hospital-building' },
                      { value: 'ONLINE', label: 'Online', icon: 'video-outline' },
                    ]}
                  />
                  <View style={styles.chips}>
                    <TextInput
                      mode="outlined"
                      dense
                      label="Patients"
                      value={r.maxText}
                      onChangeText={(t) => change(r.key, { maxText: t.replace(/\D/g, '').slice(0, 3) })}
                      keyboardType="number-pad"
                      maxLength={3}
                      style={styles.patients}
                      accessibilityLabel={`Most patients in this ${day} session`}
                    />
                    {PATIENT_CHOICES.map((n) => (
                      <Chip key={n} compact selected={r.maxText === String(n)} showSelectedCheck={false} onPress={() => change(r.key, { maxText: String(n) })}>
                        {String(n)}
                      </Chip>
                    ))}
                  </View>
                  {errors[r.key] ? (
                    <HelperText type="error">{errors[r.key]}</HelperText>
                  ) : (
                    <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                      {r.type === 'ONLINE' ? 'Online' : 'Clinic'} · {to12h(r.startTime)} – {to12h(r.endTime)} · up to {r.maxText} patients, by serial
                    </Text>
                  )}
                </View>
              ))}
              <Button mode="text" icon="plus" compact style={styles.left} onPress={() => addWindow(weekday)}>
                Add session
              </Button>
            </View>
          </Group>
        );
      })}
      {error ? <ErrorNotice message={error} /> : null}

      <TimeOffSection list={timeOff.data ?? []} loading={timeOff.loading} onChanged={() => void timeOff.run()} onSnack={setSnack} />
    </SubScreen>
  );
}

function TimeOffSection({ list, loading, onChanged, onSnack }: { list: { id: string; startsAt: string; endsAt: string; reason: string | null }[]; loading: boolean; onChanged: () => void; onSnack: (s: string) => void }) {
  const { colors } = useAppTheme();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startsAt = dhakaMidnight(from);
  // inclusive end day: off until the next midnight
  const endsAt = dhakaMidnight(to || from, 1);

  const add = async () => {
    if (!startsAt || !endsAt) {
      setError('Use DD/MM/YYYY');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await practiceApi.addTimeOff({ startsAt, endsAt, ...(reason.trim() ? { reason: reason.trim() } : {}) });
      setFrom('');
      setTo('');
      setReason('');
      onSnack('Time off added. No one can book you then.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Group label="Time off">
      {loading ? <LoadingState label="Loading…" /> : null}
      {list.map((t, i) => (
        <View key={t.id}>
          {i ? <Divider /> : null}
          <List.Item
            title={`${formatDate(t.startsAt)} → ${formatDate(new Date(new Date(t.endsAt).getTime() - 1).toISOString())}`}
            description={t.reason ?? undefined}
            left={(p) => <List.Icon {...p} icon="beach" />}
            right={() => (
              <IconButton
                icon="trash-can-outline"
                iconColor={colors.error}
                accessibilityLabel="Remove time off"
                onPress={() => void practiceApi.removeTimeOff(t.id).then(onChanged)}
              />
            )}
          />
        </View>
      ))}
      {list.length ? <Divider /> : null}
      <View style={styles.pad}>
        <View style={styles.row}>
          <TextInput mode="outlined" dense label="From" placeholder="DD/MM/YYYY" value={from} onChangeText={(t) => setFrom(maskDob(t))} keyboardType="number-pad" maxLength={10} style={styles.flex} />
          <TextInput mode="outlined" dense label="To (optional)" placeholder="DD/MM/YYYY" value={to} onChangeText={(t) => setTo(maskDob(t))} keyboardType="number-pad" maxLength={10} style={styles.flex} />
        </View>
        <TextInput mode="outlined" dense label="Reason (optional)" value={reason} onChangeText={setReason} maxLength={255} />
        {error ? <HelperText type="error">{error}</HelperText> : null}
        <Button mode="outlined" icon="calendar-remove" style={styles.left} loading={busy} disabled={busy || from.length < 10} onPress={() => void add()}>
          Add time off
        </Button>
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  window: { gap: spacing.sm },
  patients: { width: 96 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  left: { alignSelf: 'flex-start' },
});
