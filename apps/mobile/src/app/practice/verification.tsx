import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, HelperText, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { CertificatePicker } from '@/components/practice/certificate-picker';
import { PracticeFields, practiceFormErrors, toPracticeBody, type PracticeForm } from '@/components/practice/profile-form';
import { Bullets, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
import { demoApprove } from '@/lib/api/practice-mock';
import type { MyDoctorProfile } from '@/lib/api/practice-types';
import { formatDate } from '@/lib/appointments-store';
import { uploadCertificate, type PickedFile } from '@/lib/credential-upload';
import { useMyPractice, VERIFICATION } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { radius, spacing } from '@/theme';

const BMDC = /^[A-Za-z]{0,3}-?\d{3,8}$/;

/** Doctor onboarding: send BMDC registration and practice details; see the review status. */
export default function VerificationScreen() {
  const { colors } = useAppTheme();
  const profile = useMyPractice();
  const specialties = useRequest(practiceApi.specialties, { auto: [], deps: [] });
  const p = profile.data;
  /** the file from the form when its upload failed after the application went in */
  const [unsent, setUnsent] = useState<{ file: PickedFile; error: string } | null>(null);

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

      {p.verificationStatus === 'PENDING' ? <Pending profile={p} unsent={unsent} onChanged={() => void profile.run()} /> : null}

      {canApply ? (
        specialties.data ? (
          <ApplyForm
            profile={p}
            specialties={specialties.data}
            onSent={(next, failed) => {
              setUnsent(failed);
              profile.setData(next);
              // the upload changed the document status after `next` was read
              if (!failed) void profile.run();
            }}
          />
        ) : specialties.error ? (
          <ErrorNotice message={specialties.error} onRetry={() => void specialties.run()} />
        ) : (
          <LoadingState label="Loading specialties…" />
        )
      ) : null}
    </SubScreen>
  );
}

function Pending({ profile: p, unsent, onChanged }: { profile: MyDoctorProfile; unsent: { file: PickedFile; error: string } | null; onChanged: () => void }) {
  const { colors } = useAppTheme();
  const hasDoc = p.latestVerification?.documentStatus === 'AVAILABLE';
  return (
    <>
      <Text variant="bodyMedium">
        {hasDoc
          ? 'An admin is checking your application. You will get a notification when it is done.'
          : 'Your details are in. Upload your BMDC certificate so the admin can check it.'}
      </Text>
      <CertificateSection profile={p} unsent={unsent} onUploaded={onChanged} />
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
              onChanged();
              router.back();
            }}>
            Approve (demo)
          </Button>
        </View>
      ) : null}
    </>
  );
}

function CertificateSection({ profile: p, unsent, onUploaded }: { profile: MyDoctorProfile; unsent: { file: PickedFile; error: string } | null; onUploaded: () => void }) {
  const { colors } = useAppTheme();
  const v = p.latestVerification;
  const hasDoc = v?.documentStatus === 'AVAILABLE';
  const [replacing, setReplacing] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(unsent?.file ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(unsent?.error ?? null);

  const send = async () => {
    if (!file) return setError('Choose a photo or PDF of your certificate first.');
    setBusy(true);
    setError(null);
    try {
      await uploadCertificate(file);
      setReplacing(false);
      setFile(null);
      onUploaded();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (hasDoc && !replacing) {
    return (
      <View style={[styles.banner, { backgroundColor: colors.goodContainer }]}>
        <Icon name="file-check-outline" size={22} color={colors.onGood} />
        <View style={styles.flex}>
          <Text variant="bodyMedium" style={styles.bold}>
            Certificate received
          </Text>
          <Text variant="bodySmall">
            {v?.documentMimeType === 'application/pdf' ? 'PDF' : 'Photo'}
            {v?.documentUploadedAt ? ` · ${formatDate(v.documentUploadedAt)}` : ''}
          </Text>
        </View>
        <Button compact onPress={() => setReplacing(true)}>
          Replace
        </Button>
      </View>
    );
  }

  return (
    <View style={styles.gap}>
      {v?.documentStatus === 'REJECTED' ? (
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <Icon name="alert-circle-outline" size={20} color={colors.onErrorContainer} />
          <Text variant="bodySmall" style={[styles.flex, { color: colors.onErrorContainer }]}>
            The last file could not be used. Upload a clear PDF, JPG or PNG.
          </Text>
        </View>
      ) : null}
      <CertificatePicker value={file} onChange={setFile} disabled={busy} />
      {error ? <ErrorNotice message={error} /> : null}
      <View style={styles.actions}>
        {replacing ? (
          <Button disabled={busy} onPress={() => (setReplacing(false), setFile(null), setError(null))}>
            Keep current
          </Button>
        ) : null}
        <Button mode="contained" icon="upload" loading={busy} disabled={busy || !file} onPress={() => void send()}>
          {busy ? 'Uploading…' : 'Upload certificate'}
        </Button>
      </View>
    </View>
  );
}

function ApplyForm({ profile: p, specialties, onSent }: { profile: MyDoctorProfile; specialties: { id: string; name: string; nameBn: string | null }[]; onSent: (p: MyDoctorProfile, failedUpload: { file: PickedFile; error: string } | null) => void }) {
  const { colors } = useAppTheme();
  const [reg, setReg] = useState(p.registrationNumber ?? '');
  const [form, setForm] = useState<PracticeForm>({
    bio: p.bio ?? '',
    experienceYears: p.experienceYears !== null ? String(p.experienceYears) : '',
    consultationFee: p.consultationFee ?? '',
    languages: p.languages.length ? p.languages : ['bn'],
    specialtyIds: p.specialties.map((s) => s.id),
  });
  const [cert, setCert] = useState<PickedFile | null>(null);
  const [tried, setTried] = useState(false);
  const [uploading, setUploading] = useState(false);
  const send = useRequest(practiceApi.apply);

  const regError = !BMDC.test(reg.trim()) ? 'Enter your BMDC registration number, e.g. A-12345' : null;
  const certError = !cert ? 'Add a photo or PDF of your BMDC certificate' : null;
  const invalid = !!regError || !!certError || Object.values(practiceFormErrors(form)).some(Boolean);

  const submit = async () => {
    setTried(true);
    if (invalid) return;
    const next = await send.run({ registrationNumber: reg.trim().toUpperCase(), credentialType: 'BMDC_REGISTRATION', ...toPracticeBody(form) });
    if (!next || !cert) return;
    // The application exists now; the certificate goes with it. If this fails the
    // doctor can try again from the "under review" screen.
    setUploading(true);
    try {
      await uploadCertificate(cert);
      onSent(next, null);
    } catch (e) {
      onSent(next, { file: cert, error: errorMessage(e) });
    } finally {
      setUploading(false);
    }
  };
  const busy = send.loading || uploading;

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
      <CertificatePicker value={cert} onChange={setCert} error={tried ? certError : null} disabled={busy} />
      <PracticeFields value={form} onChange={setForm} specialties={specialties} showErrors={tried} />
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        Only the admin team sees your certificate. It is never shown to patients.
      </Text>
      {send.error ? <ErrorNotice message={send.error} /> : null}
      <Button mode="contained" icon="send" loading={busy} disabled={busy} onPress={() => void submit()}>
        {uploading ? 'Uploading certificate…' : p.verificationStatus === 'REJECTED' ? 'Send again' : 'Send for verification'}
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
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  note: { padding: spacing.md, borderRadius: radius.md, gap: spacing.sm },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
