import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button, Divider, List, Text } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppConfig } from '@/lib/app-config';
import { radius, spacing } from '@/theme';

const faqs = [
  { q: 'How do I book an appointment?', a: 'Open the Doctors tab, pick a doctor and tap Book. Choose a date and a clinic or online session; you get the next serial. You will get an SMS and an in-app reminder.' },
  { q: 'How do I pay?', a: 'Online visits are paid in the app when you book, with bKash, Nagad, Rocket or a card, on the secure SSLCommerz page. Pay within 15 minutes to keep your place; your serial is given once paid. Clinic visits are paid at the clinic.' },
  { q: 'Is the AI assistant a doctor?', a: 'No. It gives general health information from approved sources. It cannot diagnose or prescribe. Always follow your doctor’s advice.' },
  { q: 'Who can see my medical records?', a: 'Only you, and doctors you give consent to. Manage this in Profile → Consent management.' },
  { q: 'How do I get a refund for a cancelled appointment?', a: 'You do not need to ask. A paid online visit is refunded in full when you cancel up to 60 minutes before the session, or when the doctor cancels or does not see you. The money goes back to the account you paid from, usually within 7–10 working days. Cancelling later, or missing your turn, is not refunded.' },
];

export default function HelpScreen() {
  const { colors } = useAppTheme();
  const [snack, setSnack] = useState<string | null>(null);
  const { support, emergencyHotline } = useAppConfig();
  const open = (url: string) => Linking.openURL(url).catch(() => setSnack('Could not open this on your phone'));

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      <View style={[styles.emergency, { backgroundColor: colors.criticalContainer }]}>
        <Icon name="alert-octagon" size={22} color={colors.onCritical} />
        <View style={styles.flex}>
          <Text variant="titleSmall" style={{ color: colors.onCritical }}>
            Medical emergency?
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onCritical }}>
            Don’t wait for support. Call the national emergency number.
          </Text>
        </View>
        <Button mode="contained" buttonColor={colors.critical}
          textColor="#ffffff" icon="phone" compact onPress={() => open(`tel:${emergencyHotline}`)}>
          {emergencyHotline}
        </Button>
      </View>

      <Group label="Frequently asked questions">
        {faqs.map((f, i) => (
          <View key={f.q}>
            {i > 0 ? <Divider /> : null}
            <List.Accordion title={f.q} titleNumberOfLines={2} left={(p) => <List.Icon {...p} icon="help-circle-outline" />}>
              <Text variant="bodyMedium" style={[styles.answer, { color: colors.onSurfaceVariant }]}>
                {f.a}
              </Text>
            </List.Accordion>
          </View>
        ))}
      </Group>

      <Group label="Contact us">
        <List.Item
          title="Ask for help"
          description="Booking, payment, account or app problems. Our team replies in the app."
          left={(p) => <List.Icon {...p} icon="message-plus-outline" color={colors.primary} />}
          right={(p) => <List.Icon {...p} icon="chevron-right" />}
          onPress={() => router.push('/account/support/new' as Href)}
        />
        <Divider />
        <List.Item
          title="My requests"
          description="See replies and the status of what you sent"
          left={(p) => <List.Icon {...p} icon="inbox-outline" color={colors.primary} />}
          right={(p) => <List.Icon {...p} icon="chevron-right" />}
          onPress={() => router.push('/account/support' as Href)}
        />
        <Divider />
        <List.Item
          title="Report an app problem"
          left={(p) => <List.Icon {...p} icon="bug-outline" color={colors.primary} />}
          right={(p) => <List.Icon {...p} icon="chevron-right" />}
          onPress={() => router.push('/account/support/new?category=TECHNICAL' as Href)}
        />
        {support.phone ? (
          <>
            <Divider />
            <List.Item
              title="Call helpline"
              description={support.phone}
              left={(p) => <List.Icon {...p} icon="phone-outline" color={colors.primary} />}
              onPress={() => open(`tel:${support.phone!.replace(/[^\d+]/g, '')}`)}
            />
          </>
        ) : null}
        {support.email ? (
          <>
            <Divider />
            <List.Item
              title="Email us"
              description={support.email}
              left={(p) => <List.Icon {...p} icon="email-outline" color={colors.primary} />}
              onPress={() => open(`mailto:${support.email}`)}
            />
          </>
        ) : null}
      </Group>

      <Text variant="bodySmall" style={[styles.version, { color: colors.onSurfaceVariant }]}>
        AI Healthcare · version 1.0.0 (demo)
      </Text>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  emergency: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md },
  answer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  version: { textAlign: 'center' },
});
