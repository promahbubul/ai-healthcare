import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { PracticeFields, practiceFormErrors, toPracticeBody, type PracticeForm } from '@/components/practice/profile-form';
import { ErrorNotice, LoadingState } from '@/components/request-state';
import { SubScreen } from '@/components/sub-screen';
import { Button } from 'react-native-paper';
import { practiceApi } from '@/lib/api/practice';
import { useRequest } from '@/lib/use-request';

/** Edit bio, fee, experience, languages and specialties (PATCH /doctors/me). */
export default function EditPracticeProfileScreen() {
  const profile = useRequest(practiceApi.me, { auto: [], deps: [] });
  const specialties = useRequest(practiceApi.specialties, { auto: [], deps: [] });
  const save = useRequest(practiceApi.updateMe);
  const [form, setForm] = useState<PracticeForm | null>(null);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const p = profile.data;
    if (!p || form) return;
    setForm({
      bio: p.bio ?? '',
      experienceYears: p.experienceYears !== null ? String(p.experienceYears) : '',
      consultationFee: p.consultationFee ?? '',
      languages: p.languages,
      specialtyIds: p.specialties.map((s) => s.id),
    });
  }, [profile.data, form]);

  if (!form || !specialties.data) {
    return (
      <SubScreen>
        {profile.error || specialties.error ? <ErrorNotice message={(profile.error ?? specialties.error)!} /> : <LoadingState label="Loading…" />}
      </SubScreen>
    );
  }

  const invalid = Object.values(practiceFormErrors(form)).some(Boolean);
  const submit = async () => {
    setTried(true);
    if (invalid) return;
    if (await save.run(toPracticeBody(form))) router.back();
  };

  return (
    <SubScreen
      footer={
        <Button mode="contained" icon="content-save-outline" loading={save.loading} disabled={save.loading} onPress={() => void submit()}>
          Save
        </Button>
      }>
      <PracticeFields value={form} onChange={setForm} specialties={specialties.data} showErrors={tried} />
      {save.error ? <ErrorNotice message={save.error} /> : null}
    </SubScreen>
  );
}
