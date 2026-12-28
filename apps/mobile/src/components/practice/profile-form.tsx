import { StyleSheet, View } from 'react-native';
import { Chip, HelperText, Text, TextInput } from 'react-native-paper';

import { useAppTheme } from '@/hooks/use-app-theme';
import type { SpecialtyRef } from '@/lib/api/practice-types';
import { spacing } from '@/theme';

export type PracticeForm = {
  bio: string;
  experienceYears: string;
  consultationFee: string;
  languages: string[];
  specialtyIds: string[];
};

export const LANGUAGES = [
  { value: 'bn', label: 'বাংলা' },
  { value: 'en', label: 'English' },
];
export const MAX_SPECIALTIES = 5;

/** Same limits as the backend doctor.schema profileFields. */
export function practiceFormErrors(f: PracticeForm) {
  const years = Number(f.experienceYears);
  const fee = Number(f.consultationFee);
  return {
    specialtyIds: !f.specialtyIds.length ? 'Choose at least one specialty' : null,
    experienceYears: f.experienceYears === '' || !Number.isInteger(years) || years < 0 || years > 70 ? 'Years, 0–70' : null,
    consultationFee: f.consultationFee === '' || !Number.isFinite(fee) || fee < 0 ? 'Fee in taka' : null,
    languages: !f.languages.length ? 'Choose at least one language' : null,
    bio: f.bio.trim().length < 20 ? 'Write a short introduction (20+ characters)' : null,
  };
}

export function toPracticeBody(f: PracticeForm) {
  return {
    bio: f.bio.trim(),
    experienceYears: Number(f.experienceYears),
    consultationFee: Number(f.consultationFee),
    languages: f.languages,
    specialtyIds: f.specialtyIds,
  };
}

export function PracticeFields({
  value,
  onChange,
  specialties,
  showErrors,
}: {
  value: PracticeForm;
  onChange: (f: PracticeForm) => void;
  specialties: SpecialtyRef[];
  showErrors: boolean;
}) {
  const { colors } = useAppTheme();
  const e = practiceFormErrors(value);
  const set = (patch: Partial<PracticeForm>) => onChange({ ...value, ...patch });
  const toggle = (list: string[], v: string, max = Infinity) => (list.includes(v) ? list.filter((x) => x !== v) : list.length < max ? [...list, v] : list);

  return (
    <View style={styles.gap}>
      <View style={styles.field}>
        <Text variant="titleSmall">Specialties (up to {MAX_SPECIALTIES})</Text>
        <View style={styles.chips}>
          {specialties.map((s) => {
            const on = value.specialtyIds.includes(s.id);
            return (
              <Chip
                key={s.id}
                selected={on}
                showSelectedCheck
                mode={on ? 'flat' : 'outlined'}
                style={on ? { backgroundColor: colors.primaryContainer } : undefined}
                onPress={() => set({ specialtyIds: toggle(value.specialtyIds, s.id, MAX_SPECIALTIES) })}>
                {s.name}
              </Chip>
            );
          })}
        </View>
        {showErrors && e.specialtyIds ? <HelperText type="error">{e.specialtyIds}</HelperText> : null}
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <TextInput
            mode="outlined"
            label="Experience (years)"
            value={value.experienceYears}
            onChangeText={(t) => set({ experienceYears: t.replace(/\D/g, '').slice(0, 2) })}
            keyboardType="number-pad"
            error={showErrors && !!e.experienceYears}
          />
          {showErrors && e.experienceYears ? <HelperText type="error">{e.experienceYears}</HelperText> : null}
        </View>
        <View style={styles.flex}>
          <TextInput
            mode="outlined"
            label="Fee (৳)"
            value={value.consultationFee}
            onChangeText={(t) => set({ consultationFee: t.replace(/\D/g, '').slice(0, 6) })}
            keyboardType="number-pad"
            error={showErrors && !!e.consultationFee}
          />
          {showErrors && e.consultationFee ? <HelperText type="error">{e.consultationFee}</HelperText> : null}
        </View>
      </View>

      <View style={styles.field}>
        <Text variant="titleSmall">Languages you consult in</Text>
        <View style={styles.chips}>
          {LANGUAGES.map((l) => (
            <Chip key={l.value} selected={value.languages.includes(l.value)} showSelectedCheck onPress={() => set({ languages: toggle(value.languages, l.value) })}>
              {l.label}
            </Chip>
          ))}
        </View>
        {showErrors && e.languages ? <HelperText type="error">{e.languages}</HelperText> : null}
      </View>

      <View>
        <TextInput
          mode="outlined"
          label="About you (patients see this)"
          placeholder="Degrees, where you work, what you treat"
          value={value.bio}
          onChangeText={(t) => set({ bio: t })}
          multiline
          numberOfLines={4}
          maxLength={3000}
          error={showErrors && !!e.bio}
        />
        {showErrors && e.bio ? <HelperText type="error">{e.bio}</HelperText> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: spacing.lg },
  field: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
