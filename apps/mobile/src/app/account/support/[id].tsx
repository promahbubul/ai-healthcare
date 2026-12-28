import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/lib/api/endpoints';
import { isNotFound } from '@/lib/api/client';
import { BODY_MAX, categoryLabel, formatWhenFull, STATUS_VIEW, ticketRef } from '@/lib/support';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

type Bubble = { id: string; fromStaff: boolean; body: string; createdAt: string };

/** One support request: the conversation with support, and a reply box. */
export default function RequestDetailScreen() {
  const { colors } = useAppTheme();
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const ticket = useRequest(api.ticket, { auto: [id], deps: [id] });
  const reply = useRequest(api.replyToTicket);
  const [text, setText] = useState('');
  const [snack, setSnack] = useState<string | null>(created ? 'Request sent. We’ll reply here.' : null);

  const t = ticket.data;

  const send = async () => {
    const body = text.trim();
    if (!body || !t) return;
    const wasResolved = t.status === 'RESOLVED';
    const updated = await reply.run(t.id, body);
    if (!updated) return;
    ticket.setData(updated);
    setText('');
    setSnack(wasResolved ? 'Reply sent. The request is open again.' : 'Reply sent');
  };

  if (ticket.loading && !t) {
    return (
      <SubScreen>
        <LoadingState label="Loading request…" />
      </SubScreen>
    );
  }
  if (!t) {
    return (
      <SubScreen>
        <ErrorNotice
          message={isNotFound(ticket.rawError) ? 'This request was not found.' : (ticket.error ?? 'Could not load this request.')}
          onRetry={isNotFound(ticket.rawError) ? undefined : () => void ticket.run(id)}
        />
      </SubScreen>
    );
  }

  const status = STATUS_VIEW[t.status];
  const closed = t.status === 'CLOSED';
  const thread: Bubble[] = [{ id: 'first', fromStaff: false, body: t.body, createdAt: t.createdAt }, ...t.messages];

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        closed ? (
          <Text variant="bodySmall" style={[styles.center, { color: colors.onSurfaceVariant }]}>
            This request is closed. Start a new request if you still need help.
          </Text>
        ) : (
          <View style={styles.replyBox}>
            <TextInput
              mode="outlined"
              dense
              placeholder={t.status === 'RESOLVED' ? 'Problem back? Reply to reopen' : 'Write a reply'}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={BODY_MAX}
              style={styles.flex}
              accessibilityLabel="Reply to support"
            />
            <Button
              mode="contained"
              icon="send"
              compact
              loading={reply.loading}
              disabled={reply.loading || !text.trim()}
              onPress={() => void send()}>
              Send
            </Button>
          </View>
        )
      }>
      <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
        <Card.Content style={styles.head}>
          <View style={styles.headRow}>
            <Text variant="titleMedium" style={[styles.flex, styles.bold]}>
              {t.subject}
            </Text>
            <StatusPill tone={status.tone} label={status.label} icon={status.icon} />
          </View>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            {categoryLabel(t.category)} · {ticketRef(t.id)} · {formatWhenFull(t.createdAt)}
          </Text>
          {t.appointmentId ? (
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              About one of your appointments
            </Text>
          ) : null}
        </Card.Content>
      </Card>

      <View style={styles.thread}>
        {thread.map((m) => (
          <MessageBubble key={m.id} message={m} />
        ))}
      </View>

      {!t.firstResponseAt && t.status === 'OPEN' ? (
        <View style={[styles.waiting, { backgroundColor: colors.surfaceVariant }]}>
          <Icon name="clock-outline" size={18} color={colors.onSurfaceVariant} />
          <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
            Our team will reply here. You’ll also get a notification.
          </Text>
        </View>
      ) : null}

      {reply.error ? <ErrorNotice message={reply.error} /> : null}
    </SubScreen>
  );
}

function MessageBubble({ message: m }: { message: Bubble }) {
  const { colors } = useAppTheme();
  const mine = !m.fromStaff;
  return (
    <View
      style={[
        styles.bubble,
        mine
          ? { alignSelf: 'flex-end', backgroundColor: colors.primaryContainer }
          : { alignSelf: 'flex-start', backgroundColor: colors.surfaceVariant },
      ]}>
      <Text variant="labelSmall" style={{ color: mine ? colors.onPrimaryContainer : colors.onSurfaceVariant }}>
        {mine ? 'You' : 'Support team'} · {formatWhenFull(m.createdAt)}
      </Text>
      <Text variant="bodyMedium" style={{ color: mine ? colors.onPrimaryContainer : colors.onSurface }}>
        {m.body}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  center: { textAlign: 'center' },
  head: { gap: spacing.xs },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  thread: { gap: spacing.md },
  bubble: { maxWidth: '85%', padding: spacing.md, borderRadius: radius.md, gap: 2 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  replyBox: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
});
