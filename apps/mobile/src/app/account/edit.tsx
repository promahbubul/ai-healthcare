import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Button, HelperText, SegmentedButtons, Text, TextInput } from 'react-native-paper';

import { BloodGroupPicker } from '@/components/blood-group-picker';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { USE_MOCK_API } from '@/lib/api/client';
import { authStore, dobError, maskDob, useCurrentUser, type Gender } from '@/lib/auth-store';
import { spacing } from '@/theme';

export default function EditProfileScreen() {
  const { colors } = useAppTheme();
  const user = useCurrentUser();
  const [name, setName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email);
  const [dob, setDob] = useState(user.dob);
  const [gender, setGender] = useState<Gender>(user.gender);
  const [blood, setBlood] = useState<string | null>(user.bloodGroup);
  const [snack, setSnack] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** with the real API the email is the sign-in address: it cannot be changed here yet */
  const emailLocked = !USE_MOCK_API;

  const nameError = name.trim().length < 2;
  const emailError = email.length > 0 && !/^\S+@\S+\.\S+$/.test(email);
  const dobMsg = dob ? dobError(dob) : null; // optional: may be added later

  const save = () => {
    setSaving(true);
    void authStore
      .updateProfile({
        fullName: name.trim(),
        ...(emailLocked ? {} : { email: email.trim() }),
        dob,
        gender,
        bloodGroup: blood,
      })
      .then((err) => {
        setSaving(false);
        if (err) setSnack(err);
        else router.back();
      });
  };

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        <Button mode="contained" disabled={nameError || emailError || !!dobMsg || saving} loading={saving} onPress={save}>
          Save changes
        </Button>
      }>
      <View style={styles.avatarBox}>
        <Avatar.Text size={88} label={user.initials} style={{ backgroundColor: colors.primaryContainer }} color={colors.onPrimaryContainer} />
        <Button mode="text" icon="camera-outline" onPress={() => setSnack('Photo upload will use the camera or gallery')}>
          Change photo
        </Button>
      </View>

      <View style={styles.form}>
        <View>
          <TextInput mode="outlined" label="Full name" value={name} onChangeText={setName} error={nameError} />
          <HelperText type="error" visible={nameError}>
            Please enter your name
          </HelperText>
        </View>
        <View>
          <TextInput mode="outlined" label="Mobile number" value={user.phone} disabled left={<TextInput.Icon icon="phone-outline" />} />
          <HelperText type="info" visible>
            Your number is used to log in, so it can&apos;t be changed here.
          </HelperText>
        </View>
        <View>
          <TextInput
            mode="outlined"
            label="Email (optional)"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            error={emailError}
            disabled={emailLocked}
            left={<TextInput.Icon icon="email-outline" />}
          />
          <HelperText type={emailError ? 'error' : 'info'} visible={emailError || emailLocked}>
            {emailError ? 'Enter a valid email address' : 'To change your email, contact support.'}
          </HelperText>
        </View>
        <View>
          <TextInput
            mode="outlined"
            label="Date of birth (DD/MM/YYYY)"
            value={dob}
            onChangeText={(t) => setDob(maskDob(t))}
            keyboardType="number-pad"
            maxLength={10}
            error={!!dobMsg}
            left={<TextInput.Icon icon="calendar-outline" />}
          />
          <HelperText type="error" visible={!!dobMsg}>
            {dobMsg}
          </HelperText>
        </View>

        <View style={styles.field}>
          <Text variant="labelLarge">Gender</Text>
          <SegmentedButtons
            value={gender}
            onValueChange={(v) => setGender(v as Gender)}
            buttons={[
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
              { value: 'other', label: 'Other' },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text variant="labelLarge">Blood group</Text>
          <BloodGroupPicker value={blood} onChange={setBlood} />
        </View>
      </View>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  avatarBox: { alignItems: 'center', gap: spacing.xs },
  form: { gap: spacing.sm },
  field: { gap: spacing.sm, marginTop: spacing.sm },
});
