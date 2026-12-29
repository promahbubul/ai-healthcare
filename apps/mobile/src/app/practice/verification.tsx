import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, HelperText, Switch, Text, TextInput } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { CertificatePicker } from '@/components/practice/certificate-picker';
import { PracticeFields, practiceFormErrors, toPracticeBody, type PracticeForm } from '@/components/practice/profile-form';
import { Bullets, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
import { demoApprove } from '@/lib/api/practice-mock';
import type { DocumentKind, MyDoctorProfile } from '@/lib/api/practice-types';
import { formatDate } from '@/lib/appointments-store';
import { uploadDocument, type PickedFile } from '@/lib/credential-upload';
import { useMyPractice, VERIFICATION } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { radius, spacing } from '@/theme';

const BMDC = /^[A-Za-z]{0,3}-?\d{3,8}$/;

/** what each paper is, as the doctor sees it */
const PAPER: Record<DocumentKind, { title: string; hint: string; icon: IconName }> = {
  BMDC_CERTIFICATE: {
    title: 'BMDC registration certificate',
    hint: 'A clear photo or PDF where your name and registration number can be read.',
    icon: 'file-certificate-outline',
  },
  NID_FRONT: { title: 'National ID card (front)', hint: 'The side with your photo, name and NID number.', icon: 'card-account-details-outline' },
  NID_BACK: { title: 'National ID card (back)', hint: 'The other side of the same card.', icon: 'card-bulleted-outline' },
  SPECIALIST_DEGREE: { title: 'Specialist degree certificate', hint: 'Your FCPS, MD, MS or other specialist degree certificate.', icon: 'school-outline' },
};
const papersFor = (specialist: boolean): DocumentKind[] => ['BMDC_CERTIFICATE', 'NID_FRONT', 'NID_BACK', ...(specialist ? (['SPECIALIST_DEGREE'] as const) : [])];

/** papers picked in the form whose upload failed after the application went in */
type Unsent = Partial<Record<DocumentKind, { file: PickedFile; error: string }>>;

/** Doctor onboarding: send BMDC registration and practice details; see the review status. */
export default function VerificationScreen() {
  const { colors } = useAppTheme();
  const profile = useMyPractice();
  const specialties = useRequest(practiceApi.specialties, { auto: [], deps: [] });
  const p = profile.data;
  /** files from the form whose upload failed after the application went in */
  const [unsent, setUnsent] = useState<Unsent>({});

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
              // the uploads changed the papers after `next` was read
              void profile.run();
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

function Pending({ profile: p, unsent, onChanged }: { profile: MyDoctorProfile; unsent: Unsent; onChanged: () => void }) {
  const { colors } = useAppTheme();
  const v = p.latestVerification;
  const missing = v?.missingDocuments ?? [];
  const kinds = v?.documents?.map((d) => d.kind) ?? papersFor(!!v?.isSpecialist);
  return (
    <>
      <Text variant="bodyMedium">
        {missing.length
          ? `Your details are in. Upload ${missing.length === 1 ? 'this paper' : `these ${missing.length} papers`} so the admin can check and approve you: ${missing.map((k) => PAPER[k].title).join(', ')}.`
          : 'All your papers are in. An admin is checking your application. You will get a notification when it is done.'}
      </Text>
      {kinds.map((kind) => (
        <PaperSection key={kind} kind={kind} profile={p} unsent={unsent[kind] ?? null} onUploaded={onChanged} />
      ))}
      <Bullets
        items={[
          `BMDC registration: ${p.registrationNumber ?? '—'}`,
          `Specialist degree: ${v?.isSpecialist ? (v.specialistDegree ?? 'yes') : 'none (MBBS)'}`,
          `Specialties: ${p.specialties.map((s) => s.name).join(', ') || '—'}`,
          `Fee: ${p.consultationFee ? `৳${p.consultationFee}` : '—'} · Experience: ${p.experienceYears ?? '—'} years`,
        ]}
        icon="check"
      />
      {USE_MOCK_API ? (
        <View style={[styles.note, { backgroundColor: colors.surfaceVariant }]}>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            {missing.length
              ? 'Demo mode: an admin cannot approve until every paper is uploaded. Upload them above to try approving.'
              : 'Demo mode: no admin is reviewing. Approve it yourself to try the rest of the doctor app.'}
          </Text>
          <Button
            mode="outlined"
            icon="check"
            style={styles.left}
            disabled={missing.length > 0}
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

/** one paper of the application: received, or pick and upload it */
function PaperSection({
  kind,
  profile: p,
  unsent,
  onUploaded,
}: {
  kind: DocumentKind;
  profile: MyDoctorProfile;
  unsent: { file: PickedFile; error: string } | null;
  onUploaded: () => void;
}) {
  const { colors } = useAppTheme();
  const doc = p.latestVerification?.documents?.find((d) => d.kind === kind);
  const status = doc?.status ?? (kind === 'BMDC_CERTIFICATE' ? p.latestVerification?.documentStatus : null);
  const received = status === 'AVAILABLE';
  const [replacing, setReplacing] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(unsent?.file ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(unsent?.error ?? null);
  const info = PAPER[kind];

  const send = async () => {
    if (!file) return setError('Choose a photo or PDF first.');
    setBusy(true);
    setError(null);
    try {
      await uploadDocument(kind, file);
      setReplacing(false);
      setFile(null);
      onUploaded();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (received && !replacing) {
    const mime = doc?.mimeType ?? p.latestVerification?.documentMimeType;
    const at = doc?.uploadedAt ?? p.latestVerification?.documentUploadedAt;
    return (
      <View style={[styles.banner, { backgroundColor: colors.goodContainer }]}>
        <Icon name="file-check-outline" size={22} color={colors.onGood} />
        <View style={styles.flex}>
          <Text variant="bodyMedium" style={styles.bold}>
            {info.title}
          </Text>
          <Text variant="bodySmall">
            Received · {mime === 'application/pdf' ? 'PDF' : 'Photo'}
            {at ? ` · ${formatDate(at)}` : ''}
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
      {status === 'REJECTED' ? (
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <Icon name="alert-circle-outline" size={20} color={colors.onErrorContainer} />
          <Text variant="bodySmall" style={[styles.flex, { color: colors.onErrorContainer }]}>
            The last file of your {info.title.toLowerCase()} could not be used. Upload a clear PDF, JPG or PNG.
          </Text>
        </View>
      ) : null}
      <CertificatePicker value={file} onChange={setFile} disabled={busy} title={info.title} hint={info.hint} icon={info.icon} />
      {error ? <ErrorNotice message={error} /> : null}
      <View style={styles.actions}>
        {replacing ? (
          <Button disabled={busy} onPress={() => (setReplacing(false), setFile(null), setError(null))}>
            Keep current
          </Button>
        ) : null}
        <Button mode="contained" icon="upload" loading={busy} disabled={busy || !file} onPress={() => void send()}>
          {busy ? 'Uploading…' : 'Upload'}
        </Button>
      </View>
    </View>
  );
}

function ApplyForm({ profile: p, specialties, onSent }: { profile: MyDoctorProfile; specialties: { id: string; name: string; nameBn: string | null }[]; onSent: (p: MyDoctorProfile, failedUploads: Unsent) => void }) {
  const { colors } = useAppTheme();
  const [reg, setReg] = useState(p.registrationNumber ?? '');
  const [form, setForm] = useState<PracticeForm>({
    bio: p.bio ?? '',
    experienceYears: p.experienceYears !== null ? String(p.experienceYears) : '',
    consultationFee: p.consultationFee ?? '',
    languages: p.languages.length ? p.languages : ['bn'],
    specialtyIds: p.specialties.map((s) => s.id),
  });
  const [specialist, setSpecialist] = useState(!!p.latestVerification?.isSpecialist);
  const [degree, setDegree] = useState(p.latestVerification?.specialistDegree ?? '');
  const [files, setFiles] = useState<Partial<Record<DocumentKind, PickedFile>>>({});
  const [tried, setTried] = useState(false);
  const [uploading, setUploading] = useState<DocumentKind | null>(null);
  const send = useRequest(practiceApi.apply);

  const kinds = papersFor(specialist);
  const regError = !BMDC.test(reg.trim()) ? 'Enter your BMDC registration number, e.g. A-12345' : null;
  const degreeError = specialist && degree.trim().length < 2 ? 'Name your degree, e.g. FCPS (Medicine)' : null;
  const fileError = (kind: DocumentKind) => (!files[kind] ? `Add a photo or PDF of your ${PAPER[kind].title.toLowerCase()}` : null);
  const invalid = !!regError || !!degreeError || kinds.some((k) => fileError(k)) || Object.values(practiceFormErrors(form)).some(Boolean);

  const submit = async () => {
    setTried(true);
    if (invalid) return;
    const next = await send.run({
      registrationNumber: reg.trim().toUpperCase(),
      credentialType: 'BMDC_REGISTRATION',
      isSpecialist: specialist,
      ...(specialist ? { specialistDegree: degree.trim() } : {}),
      ...toPracticeBody(form),
    });
    if (!next) return;
    // The application exists now; the papers go with it, one by one. Any that fail
    // can be uploaded again from the "under review" screen.
    const failed: Unsent = {};
    for (const kind of kinds) {
      const f = files[kind];
      if (!f) continue;
      setUploading(kind);
      try {
        await uploadDocument(kind, f);
      } catch (e) {
        failed[kind] = { file: f, error: errorMessage(e) };
      }
    }
    setUploading(null);
    onSent(next, failed);
  };
  const busy = send.loading || uploading !== null;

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
      <View style={[styles.switchRow, { borderColor: colors.outlineVariant }]}>
        <View style={styles.flex}>
          <Text variant="bodyLarge">I am a specialist</Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            FCPS, MD, MS or another specialist degree. Leave off if you have MBBS only.
          </Text>
        </View>
        <Switch value={specialist} onValueChange={setSpecialist} disabled={busy} />
      </View>
      {specialist ? (
        <View>
          <TextInput
            mode="outlined"
            label="Specialist degree"
            placeholder="FCPS (Medicine)"
            value={degree}
            onChangeText={setDegree}
            maxLength={150}
            error={tried && !!degreeError}
            left={<TextInput.Icon icon="school-outline" />}
          />
          {tried && degreeError ? <HelperText type="error">{degreeError}</HelperText> : null}
        </View>
      ) : null}

      <Text variant="titleSmall" style={styles.bold}>
        Papers
      </Text>
      {kinds.map((kind) => (
        <CertificatePicker
          key={kind}
          value={files[kind] ?? null}
          onChange={(f) => setFiles((x) => ({ ...x, [kind]: f ?? undefined }))}
          error={tried ? fileError(kind) : null}
          disabled={busy}
          title={PAPER[kind].title}
          hint={PAPER[kind].hint}
          icon={PAPER[kind].icon}
        />
      ))}
      <PracticeFields value={form} onChange={setForm} specialties={specialties} showErrors={tried} />
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        Only the admin team sees your papers. They are never shown to patients.
      </Text>
      {send.error ? <ErrorNotice message={send.error} /> : null}
      <Button mode="contained" icon="send" loading={busy} disabled={busy} onPress={() => void submit()}>
        {uploading ? `Uploading ${PAPER[uploading].title.toLowerCase()}…` : p.verificationStatus === 'REJECTED' ? 'Send again' : 'Send for verification'}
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
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md },
});
