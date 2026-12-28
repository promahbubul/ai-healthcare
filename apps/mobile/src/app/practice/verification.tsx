import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, HelperText, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { PracticeFields, practiceFormErrors, toPracticeBody, type PracticeForm } from '@/components/practice/profile-form';
import { Bullets, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { USE_MOCK_API } from '@/lib/api/client';
import { practiceApi } from '@/lib/api/practice';
import { demoApprove } from '@/lib/api/practice-mock';
import type { MyDoctorProfile } from '@/lib/api/practice-types';
import { formatDate } from '@/lib/appointments-store';
import { useMyPractice, VERIFICATION } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

const BMDC = /^[A-Za-z]{0,3}-?\d{3,8}$/;

/** Doctor onboarding: send BMDC registration and practice details; see the review status. */
export default function VerificationScreen() {
  const { colors } = useAppTheme();
  const profile = useMyPractice();
  const specialties = useRequest(practiceApi.specialties, { auto: [], deps: [] });
  const p = profile.data;

  if (profile.loading && !p) {
    return (
      <SubScreen>
        <LoadingState label="Loading…" />
      </SubScreen>
    );
  }
  if (!p) {
    return (
      <SubScreen>
        <ErrorNotice message={profile.error ?? 'Could not load.'} onRetry={() => void profile.run()} />
      </SubScreen>
    );
  }

  const v = VERIFICATION[p.verificationStatus];
  const canApply = p.verificationStatus === 'NOT_SUBMITTED' || p.verificationStatus === 'REJECTED';

  return (
    <SubScreen>
      <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
        <Card.Content style={styles.gap}>
          <View style={styles.rowBetween}>
            <Text variant="titleMedium" style={styles.bold}>
              Status
            </Text>
            <StatusPill tone={v.tone} label={v.label} icon={v.icon} />
          </View>
          {p.latestVerification ? (
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              Sent {formatDate(p.latestVerification.createdAt)}
              {p.latestVerification.reviewedAt ? ` · reviewed ${formatDate(p.latestVerification.reviewedAt)}` : ''}
            </Text>
          ) : null}
          {p.latestVerification?.reviewNotes ? (
            <View style={[styles.note, { backgroundColor: colors.surfaceVariant }]}>
              <Text variant="bodyMedium">Reviewer: {p.latestVerification.reviewNotes}</Text>
            </View>
          ) : null}
        </Card.Content>
      </Card>

      {p.verificationStatus === 'APPROVED' ? (
        <View style={[styles.banner, { backgroundColor: colors.goodContainer }]}>
          <Icon name="check-decagram" size={22} color={colors.onGood} />
          <Text variant="bodyMedium" style={styles.flex}>
            You are verified. Patients can find and book you. To change your BMDC number, contact support.
          </Text>
        </View>
      ) : null}

      {p.verificationStatus === 'PENDING' ? <Pending profile={p} onApproved={() => void profile.run()} /> : null}

      {canApply ? (
        specialties.data ? (
          <ApplyForm profile={p} specialties={specialties.data} onSent={(next) => profile.setData(next)} />
        ) : specialties.error ? (
          <ErrorNotice message={specialties.error} onRetry={() => void specialties.run()} />
        ) : (
          <LoadingState label="Loading specialties…" />
        )
      ) : null}
    </SubScreen>
  );
}

function Pending({ profile: p, onApproved }: { profile: MyDoctorProfile; onApproved: () => void }) {
  const { colors } = useAppTheme();
  return (
    <>
      <Text variant="bodyMedium">An admin is checking your application. You will get a notification when it is done.</Text>
      <Bullets
        items={[
          `BMDC registration: ${p.registrationNumber ?? '—'}`,
          `Specialties: ${p.specialties.map((s) => s.name).join(', ') || '—'}`,
          `Fee: ${p.consultationFee ? `৳${p.consultationFee}` : '—'} · Experience: ${p.experienceYears ?? '—'} years`,
        ]}
        icon="check"
      />
      {USE_MOCK_API ? (
        <View style={[styles.note, { backgroundColor: colors.surfaceVariant }]}>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            Demo mode: no admin is reviewing. Approve it yourself to try the rest of the doctor app.
          </Text>
          <Button
            mode="outlined"
            icon="check"
            style={styles.left}
            onPress={() => {
              demoApprove();
              onApproved();
              router.back();
            }}>
            Approve (demo)
          </Button>
        </View>
      ) : null}
    </>
  );
}

function ApplyForm({ profile: p, specialties, onSent }: { profile: MyDoctorProfile; specialties: { id: string; name: string; nameBn: string | null }[]; onSent: (p: MyDoctorProfile) => void }) {
  const { colors } = useAppTheme();
  const [reg, setReg] = useState(p.registrationNumber ?? '');
  const [form, setForm] = useState<PracticeForm>({
    bio: p.bio ?? '',
    experienceYears: p.experienceYears !== null ? String(p.experienceYears) : '',
    consultationFee: p.consultationFee ?? '',
    languages: p.languages.length ? p.languages : ['bn'],
    specialtyIds: p.specialties.map((s) => s.id),
  });
  const [tried, setTried] = useState(false);
  const send = useRequest(practiceApi.apply);

  const regError = !BMDC.test(reg.trim()) ? 'Enter your BMDC registration number, e.g. A-12345' : null;
  const invalid = !!regError || Object.values(practiceFormErrors(form)).some(Boolean);

  const submit = async () => {
    setTried(true);
    if (invalid) return;
    const next = await send.run({ registrationNumber: reg.trim().toUpperCase(), credentialType: 'BMDC_REGISTRATION', ...toPracticeBody(form) });
    if (next) onSent(next);
  };

  return (
    <View style={styles.gapLg}>
      <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
        Patients see verified doctors only. An admin checks your number with BMDC, usually in 1–2 working days.
      </Text>
      <View>
        <TextInput
          mode="outlined"
          label="BMDC registration number"
          placeholder="A-12345"
          value={reg}
          onChangeText={setReg}
          autoCapitalize="characters"
          maxLength={20}
          error={tried && !!regError}
          left={<TextInput.Icon icon="card-account-details-outline" />}
        />
        {tried && regError ? <HelperText type="error">{regError}</HelperText> : null}
      </View>
      <PracticeFields value={form} onChange={setForm} specialties={specialties} showErrors={tried} />
      <View style={[styles.banner, { backgroundColor: colors.surfaceVariant }]}>
        <Icon name="file-certificate-outline" size={20} color={colors.onSurfaceVariant} />
        <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
          Certificate photo upload is coming soon. The admin may ask you for it in a support message.
        </Text>
      </View>
      {send.error ? <ErrorNotice message={send.error} /> : null}
      <Button mode="contained" icon="send" loading={send.loading} disabled={send.loading} onPress={() => void submit()}>
        {p.verificationStatus === 'REJECTED' ? 'Send again' : 'Send for verification'}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  gap: { gap: spacing.sm },
  gapLg: { gap: spacing.lg },
  left: { alignSelf: 'flex-start' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  note: { padding: spacing.md, borderRadius: radius.md, gap: spacing.sm },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
