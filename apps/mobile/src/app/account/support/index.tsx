import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Divider, List, Text } from 'react-native-paper';

import { EmptyState, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/lib/api/endpoints';
import type { SupportTicket } from '@/lib/api/types';
import { relativeDay } from '@/lib/appointments-store';
import { categoryIcon, categoryLabel, isActive, STATUS_VIEW, ticketRef } from '@/lib/support';
import { useRequest } from '@/lib/use-request';
import { spacing } from '@/theme';

/** The user's own support requests, newest activity first. */
export default function MyRequestsScreen() {
  const { data, error, loading, run } = useRequestList();

  const items = data?.items ?? [];
  const active = items.filter((t) => isActive(t.status));
  const done = items.filter((t) => !isActive(t.status));

  return (
    <SubScreen
      footer={
        <Button mode="contained" icon="plus" onPress={() => router.push('/account/support/new' as Href)}>
          New request
        </Button>
      }>
      {loading && !data ? <LoadingState label="Loading your requests…" /> : null}
      {error ? <ErrorNotice message={error} onRetry={() => void run()} /> : null}

      {data && !items.length ? (
        <EmptyState
          icon="lifebuoy"
          title="No requests yet"
          body="Problem with a booking, a payment or the app? Send us a request and our team will reply here."
        />
      ) : null}

      {active.length ? <TicketGroup label={`Open (${active.length})`} tickets={active} /> : null}
      {done.length ? <TicketGroup label="Resolved & closed" tickets={done} /> : null}
    </SubScreen>
  );
}

/** Reloads every time the screen comes into view, so a new request or reply shows up. */
function useRequestList() {
  const req = useRequest(api.myTickets);
  useFocusEffect(
    useCallback(() => {
      void req.run();
    }, [req.run]),
  );
  return req;
}

function TicketGroup({ label, tickets }: { label: string; tickets: SupportTicket[] }) {
  const { colors } = useAppTheme();
  return (
    <Group label={label}>
      {tickets.map((t, i) => {
        const status = STATUS_VIEW[t.status];
        const replied = t.firstResponseAt && isActive(t.status) ? ' · Support replied' : '';
        return (
          <View key={t.id}>
            {i ? <Divider /> : null}
            <List.Item
              title={t.subject}
              titleNumberOfLines={2}
              description={() => (
                <View style={styles.desc}>
                  <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                    {categoryLabel(t.category)} · {ticketRef(t.id)} · {relativeDay(t.lastActivityAt)}
                    {replied}
                  </Text>
                  <StatusPill tone={status.tone} label={status.label} icon={status.icon} />
                </View>
              )}
              onPress={() => router.push(`/account/support/${t.id}` as Href)}
              accessibilityLabel={`${t.subject}, ${status.label}`}
              left={(p) => <List.Icon {...p} icon={categoryIcon(t.category)} color={colors.primary} />}
              right={(p) => <List.Icon {...p} icon="chevron-right" />}
            />
          </View>
        );
      })}
    </Group>
  );
}

const styles = StyleSheet.create({
  desc: { gap: spacing.xs, marginTop: 2 },
});
