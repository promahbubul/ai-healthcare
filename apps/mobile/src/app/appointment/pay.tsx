import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Button, Dialog, Portal, RadioButton, Text } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/lib/api/endpoints';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import {
  appointmentsStore,
  awaitingPayment,
  CHANGE_CUTOFF_LABEL,
  formatDate,
  formatTime,
  PAYMENT_MINUTES,
  useAppointments,
  visitEndsAt,
} from '@/lib/appointments-store';
import { useDoctor } from '@/lib/doctors-store';
import { DEMO_METHODS, openPaymentPage, timeLeft } from '@/lib/payments';
import { radius, spacing } from '@/theme';

/**
 * Pay for an online visit. The place in the session is kept for PAYMENT_MINUTES; the serial is given
 * once the payment arrives, in payment order. With the API this opens the SSLCommerz page; in the demo
 * the app shows its own sheet and no money moves.
 */
export default function PayScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { appointments } = useAppointments();
  const appointment = appointments.find((a) => a.id === id);
  const { doctor } = useDoctor(appointment?.doctorId);
  const now = useSecond();

  const [method, setMethod] = useState<string>(DEMO_METHODS[0].id);
  const [busy, setBusy] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [dropOpen, setDropOpen] = useState(false);

  if (!appointment || !doctor) {
    return (
      <SubScreen>
        <View style={styles.center}>
          <Icon name="calendar-question" size={44} color={colors.onSurfaceVariant} />
          <Text variant="titleMedium">Booking not found</Text>
          <Button mode="contained" onPress={() => router.dismissTo('/')}>
            Back to home
          </Button>
        </View>
      </SubScreen>
    );
  }

  const payment = appointment.payment;
  const open = awaitingPayment(appointment, now);
  const left = payment?.payBy ? new Date(payment.payBy).getTime() - now : 0;
  const hours = `${formatTime(appointment.startsAt)} – ${formatTime(new Date(visitEndsAt(appointment)).toISOString())}`;
  const done = () => router.replace({ pathname: '/doctor/confirmed', params: { appointmentId: appointment.id } });

  const pay = async () => {
    setBusy(true);
    try {
      if (USE_MOCK_API) {
        // demo: the gateway takes a moment, then says paid
        await new Promise((r) => setTimeout(r, 1200));
        const result = appointmentsStore.pay(appointment.id, method === 'Card' ? 'card' : method);
        if (typeof result === 'string') setSnack(result);
        else done();
        return;
      }
      const started = await api.startPayment(appointment.id);
      const payUrl = started.payment?.payUrl;
      if (!payUrl) {
        setSnack('The payment page could not be opened. Please try again.');
        return;
      }
      const outcome = await openPaymentPage(payUrl);
      // the server has the final word (SSLCommerz tells it directly): read the booking again
      const fresh = await appointmentsStore.refresh(appointment.id);
      const confirmed = typeof fresh !== 'string' && fresh.status === 'confirmed';
      if (confirmed) done();
      else if (typeof fresh !== 'string' && fresh.payment?.status === 'refund_pending') {
        setSnack('The session filled up before your payment arrived. The full amount is being refunded.');
      } else if (outcome === 'failed') setSnack('The payment did not go through. Nothing was charged. You can try again.');
      else if (outcome === 'cancelled') setSnack('Payment cancelled. Your place is kept until the timer runs out.');
      else {
        setSnack('We are checking your payment. If it went through, your serial appears in a minute.');
        // check once more shortly: the gateway's confirmation can arrive a little later
        setTimeout(() => {
          void appointmentsStore.refresh(appointment.id).then((again) => {
            if (typeof again !== 'string' && again.status === 'confirmed') done();
          });
        }, 5_000);
      }
    } catch (e) {
      setSnack(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const drop = () => {
    setDropOpen(false);
    void appointmentsStore.cancel(appointment.id, 'Did not pay').then((err) => {
      if (err) setSnack(err);
      else router.dismissTo('/');
    });
  };

  if (!open) {
    const paid = appointment.status === 'confirmed';
    return (
      <SubScreen
        footer={
          <Button
            mode="contained"
            icon={paid ? 'check' : 'calendar-plus'}
            onPress={() =>
              paid ? done() : router.replace({ pathname: '/doctor/book', params: { id: doctor.id } })
            }>
            {paid ? 'See your serial' : 'Book again'}
          </Button>
        }>
        <View style={styles.center}>
          <Icon name={paid ? 'check-circle' : 'timer-off-outline'} size={48} color={paid ? colors.good : colors.onSurfaceVariant} />
          <Text variant="titleLarge" style={styles.bold}>
            {paid ? 'Already paid' : 'Time to pay is over'}
          </Text>
          <Text variant="bodyMedium" style={[styles.centerText, { color: colors.onSurfaceVariant }]}>
            {paid
              ? 'This visit is paid and your serial is booked.'
              : 'The place was released for other patients. Nothing was charged.'}
          </Text>
        </View>
      </SubScreen>
    );
  }

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        <View style={styles.footer}>
          <Button mode="contained" icon="lock-outline" onPress={() => void pay()} loading={busy} disabled={busy}>
            {busy ? 'Paying…' : `Pay ৳${payment!.amount}`}
          </Button>
          <Button mode="text" textColor={colors.error} disabled={busy} onPress={() => setDropOpen(true)}>
            Cancel booking
          </Button>
        </View>
      }>
      {/* amount and timer */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        <View style={styles.doctorRow}>
          <Avatar.Text size={44} label={doctor.initials} style={{ backgroundColor: colors.primaryContainer }} color={colors.onPrimaryContainer} />
          <View style={styles.flex}>
            <Text variant="titleMedium" style={styles.bold}>
              {doctor.name}
            </Text>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              Video visit · {formatDate(appointment.startsAt)}, {hours}
            </Text>
          </View>
        </View>
        <View style={styles.amountRow}>
          <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
            To pay
          </Text>
          <Text variant="headlineMedium" style={styles.bold} accessibilityLabel={`${payment!.amount} taka`}>
            ৳{payment!.amount}
          </Text>
        </View>
        <View
          style={[styles.timer, { backgroundColor: left < 3 * 60_000 ? colors.errorContainer : colors.warningContainer }]}
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Pay within ${Math.ceil(left / 60_000)} minutes to keep your place`}>
          <Icon name="timer-sand" size={18} color={colors.onSurface} />
          <Text variant="labelLarge" style={styles.flex}>
            Pay within {timeLeft(left)} to keep your place
          </Text>
        </View>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Your serial is given when the payment arrives. Unpaid places are released after {PAYMENT_MINUTES} minutes.
        </Text>
      </View>

      {USE_MOCK_API ? (
        <Group label="Pay with">
          <RadioButton.Group value={method} onValueChange={setMethod}>
            {DEMO_METHODS.map((m) => (
              <RadioButton.Item
                key={m.id}
                value={m.id}
                label={m.label}
                labelVariant="bodyLarge"
                disabled={busy}
                style={styles.radio}
              />
            ))}
          </RadioButton.Group>
          <Text variant="bodySmall" style={[styles.note, { color: colors.onSurfaceVariant }]}>
            Demo: no money moves. In the full app the SSLCommerz page opens here.
          </Text>
        </Group>
      ) : (
        <Group label="How you pay">
          <View style={styles.rules}>
            <Rule icon="shield-lock-outline" text="The secure SSLCommerz page opens. Pay with bKash, Nagad, Rocket or a card." />
            <Rule icon="arrow-u-left-top" text="When you finish, you come back here and see your serial." />
          </View>
        </Group>
      )}

      <Group label="Refunds">
        <View style={styles.rules}>
          <Rule icon="cash-refund" text={`Cancel up to ${CHANGE_CUTOFF_LABEL} before the session starts: full refund.`} />
          <Rule icon="account-cancel-outline" text="The doctor cancels or does not see you: full refund." />
          <Rule icon="clock-alert-outline" text={`Cancelling later than ${CHANGE_CUTOFF_LABEL} before, or missing your turn: no refund.`} />
          <Rule icon="bank-transfer" text="Refunds go back to the account you paid from, usually within 7–10 working days." />
        </View>
      </Group>

      <View style={styles.secure}>
        <Icon name="lock-outline" size={14} color={colors.onSurfaceVariant} />
        <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
          Payments by SSLCommerz. We never see your card or PIN.
        </Text>
      </View>

      <Portal>
        <Dialog visible={dropOpen} onDismiss={() => setDropOpen(false)}>
          <Dialog.Title>Cancel this booking?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">Nothing has been charged. Your place goes to other patients.</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDropOpen(false)}>Keep it</Button>
            <Button textColor={colors.error} onPress={drop}>
              Cancel booking
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

function Rule({ icon, text }: { icon: IconName; text: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.rule}>
      <Icon name={icon} size={18} color={colors.primary} />
      <Text variant="bodyMedium" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
        {text}
      </Text>
    </View>
  );
}

/** tick every second for the pay timer */
function useSecond() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  center: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  centerText: { textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  doctorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, padding: spacing.md },
  radio: { paddingHorizontal: spacing.lg },
  note: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  rules: { padding: spacing.lg, gap: spacing.md },
  rule: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  secure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  footer: { gap: spacing.xs },
});
