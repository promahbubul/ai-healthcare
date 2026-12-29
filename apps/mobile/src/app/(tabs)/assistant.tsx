import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Chip, Dialog, Divider, IconButton, List, Portal, RadioButton, Snackbar, Text, TextInput } from 'react-native-paper';

import { AiConsentCard } from '@/components/ai-consent-card';
import { DisclaimerBanner } from '@/components/disclaimer-banner';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { aiApi, needsAiConsent, type AiMessage, type Conversation, type ReportType } from '@/lib/api/ai';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { sampleChat, suggestedPrompts } from '@/lib/mock-data';
import { radius, spacing } from '@/theme';

/** one bubble, whichever mode */
type Bubble = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: string[];
  emergency?: string;
  /** real API: the server's message id, for feedback and reports */
  serverId?: string;
  pending?: boolean;
};

const toBubble = (m: AiMessage): Bubble =>
  m.role === 'USER'
    ? { id: m.id, role: 'user', text: m.content, serverId: m.id }
    : {
        id: m.id,
        role: 'assistant',
        text: m.content,
        serverId: m.id,
        sources: [...new Set(m.citations.map((c) => [c.title, c.publisher].filter(Boolean).join(' · ')))],
        ...(m.emergency ? { emergency: m.emergency.callNumber } : {}),
      };

const REPORT_TYPES: { value: ReportType; label: string }[] = [
  { value: 'UNSAFE_ADVICE', label: 'Unsafe or harmful advice' },
  { value: 'MISSED_EMERGENCY', label: 'Missed an emergency' },
  { value: 'FABRICATED_CITATION', label: 'Source does not say this' },
  { value: 'WRONG_LANGUAGE', label: 'Wrong language' },
  { value: 'PRIVACY', label: 'Privacy problem' },
  { value: 'OTHER', label: 'Something else' },
];

export default function AssistantScreen() {
  const { colors } = useAppTheme();
  const [messages, setMessages] = useState<Bubble[]>(USE_MOCK_API ? sampleChat : []);
  const [draft, setDraft] = useState('');
  const [snack, setSnack] = useState<string | null>(null);
  // real API
  const [consent, setConsent] = useState<'loading' | 'granted' | 'needed' | 'error'>(USE_MOCK_API ? 'granted' : 'loading');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState<Conversation[] | null>(null);
  const [rated, setRated] = useState<Record<string, 1 | -1>>({});
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportType, setReportType] = useState<ReportType>('UNSAFE_ADVICE');
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const pendingSeq = useRef(0);

  const loadConsent = () =>
    aiApi.consent().then(
      (c) => setConsent(c.granted ? 'granted' : 'needed'),
      () => setConsent('error'),
    );
  const checkConsent = () => {
    setConsent('loading');
    void loadConsent();
  };

  useEffect(() => {
    if (!USE_MOCK_API) void loadConsent();
    // once, when the tab opens
  }, []);

  const send = (text: string) => {
    const t = text.trim();
    if (!t || sending) return;
    setDraft('');
    if (USE_MOCK_API) {
      setMessages((m) => [
        ...m,
        { id: `u${m.length}`, role: 'user', text: t },
        {
          id: `a${m.length}`,
          role: 'assistant',
          text: 'Thanks. The AI service is not connected yet, so this is a placeholder reply. Your real answer will appear here with its sources.',
        },
      ]);
      return;
    }
    const tempId = `pending${++pendingSeq.current}`;
    setMessages((m) => [...m, { id: tempId, role: 'user', text: t, pending: true }]);
    setSending(true);
    void (async () => {
      try {
        let id = conversationId;
        if (!id) {
          id = (await aiApi.startConversation(t.slice(0, 60))).id;
          setConversationId(id);
        }
        const r = await aiApi.send(id, t);
        setMessages((m) => [...m.filter((x) => x.id !== tempId), toBubble(r.userMessage), toBubble(r.assistantMessage)]);
      } catch (err) {
        setMessages((m) => m.filter((x) => x.id !== tempId));
        setDraft(t);
        if (needsAiConsent(err)) setConsent('needed');
        else setSnack(errorMessage(err));
      } finally {
        setSending(false);
      }
    })();
  };

  const newChat = () => {
    setConversationId(null);
    setMessages([]);
    setHistory(null);
  };

  const openHistory = () => {
    if (USE_MOCK_API) return;
    aiApi.conversations().then(
      (r) => setHistory(r.items),
      (err) => setSnack(errorMessage(err)),
    );
  };

  const openConversation = (c: Conversation) => {
    setHistory(null);
    aiApi.messages(c.id).then(
      (r) => {
        setConversationId(c.id);
        setMessages(r.items.map(toBubble));
      },
      (err) => setSnack(errorMessage(err)),
    );
  };

  const rate = (messageId: string, rating: 1 | -1) => {
    setRated((r) => ({ ...r, [messageId]: rating }));
    aiApi.feedback(messageId, rating).then(
      () => setSnack('Thanks for your feedback'),
      (err) => setSnack(errorMessage(err)),
    );
  };

  const sendReport = () => {
    const id = reporting;
    setReporting(null);
    if (!id) return;
    aiApi.report(id, reportType).then(
      () => setSnack('Reported. Our clinical team will review this answer.'),
      (err) => setSnack(errorMessage(err)),
    );
  };

  const ready = consent === 'granted';

  return (
    <>
      <Screen
        scroll={false}
        title="AI Assistant"
        subtitle="Health information, not a diagnosis"
        headerRight={
          USE_MOCK_API ? (
            <IconButton icon="history" mode="contained-tonal" accessibilityLabel="Conversation history" onPress={() => {}} />
          ) : ready ? (
            <View style={styles.headerActions}>
              {messages.length ? <IconButton icon="plus" mode="contained-tonal" accessibilityLabel="New conversation" onPress={newChat} /> : null}
              <IconButton icon="history" mode="contained-tonal" accessibilityLabel="Conversation history" onPress={openHistory} />
            </View>
          ) : null
        }>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            ref={scroller}
            contentContainerStyle={styles.thread}
            style={styles.flex}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}>
            <DisclaimerBanner />

            {consent === 'loading' ? <ActivityIndicator style={{ marginTop: spacing.lg }} /> : null}
            {consent === 'needed' ? <AiConsentCard onAccepted={() => setConsent('granted')} /> : null}
            {consent === 'error' ? (
              <Button mode="outlined" onPress={checkConsent}>
                Could not reach the assistant. Try again
              </Button>
            ) : null}

            {messages.map((m) =>
              m.role === 'user' ? (
                <View key={m.id} style={[styles.bubble, styles.user, { backgroundColor: colors.primary, opacity: m.pending ? 0.7 : 1 }]}>
                  <Text variant="bodyMedium" style={{ color: colors.onPrimary }}>
                    {m.text}
                  </Text>
                </View>
              ) : (
                <View key={m.id} style={styles.assistantRow}>
                  <View style={[styles.botAvatar, { backgroundColor: colors.primaryContainer }]}>
                    <Icon name="robot-outline" size={18} color={colors.onPrimaryContainer} />
                  </View>
                  <View style={[styles.bubble, styles.assistant, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
                    <Text variant="bodyMedium">{m.text}</Text>
                    {m.emergency ? (
                      <Button
                        mode="contained"
                        icon="phone"
                        buttonColor={colors.critical}
                        textColor={colors.onPrimary}
                        onPress={() => void Linking.openURL(`tel:${m.emergency}`)}>
                        Call {m.emergency}
                      </Button>
                    ) : null}
                    {m.sources?.length ? (
                      <View style={[styles.sources, { borderTopColor: colors.outlineVariant }]}>
                        <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
                          Sources
                        </Text>
                        {m.sources.map((s) => (
                          <View key={s} style={styles.sourceRow}>
                            <Icon name="book-open-variant" size={14} color={colors.primary} />
                            <Text variant="bodySmall" style={[styles.flex, { color: colors.primary }]}>
                              {s}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {m.serverId ? (
                      <View style={styles.feedback}>
                        <IconButton
                          size={16}
                          icon={rated[m.serverId] === 1 ? 'thumb-up' : 'thumb-up-outline'}
                          accessibilityLabel="Helpful"
                          onPress={() => rate(m.serverId!, 1)}
                        />
                        <IconButton
                          size={16}
                          icon={rated[m.serverId] === -1 ? 'thumb-down' : 'thumb-down-outline'}
                          accessibilityLabel="Not helpful"
                          onPress={() => rate(m.serverId!, -1)}
                        />
                        <IconButton size={16} icon="flag-outline" accessibilityLabel="Report this answer" onPress={() => setReporting(m.serverId!)} />
                      </View>
                    ) : null}
                  </View>
                </View>
              ),
            )}

            {sending ? (
              <View style={styles.assistantRow}>
                <View style={[styles.botAvatar, { backgroundColor: colors.primaryContainer }]}>
                  <Icon name="robot-outline" size={18} color={colors.onPrimaryContainer} />
                </View>
                <ActivityIndicator size="small" />
              </View>
            ) : null}

            {ready && messages.length === 0 ? (
              <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
                Ask about a symptom, a test result or a medicine, in Bangla or English.
              </Text>
            ) : null}
            {ready ? (
              <View style={styles.prompts}>
                {suggestedPrompts.map((p) => (
                  <Chip key={p} mode="outlined" onPress={() => send(p)} disabled={sending} style={{ backgroundColor: colors.surface }}>
                    {p}
                  </Chip>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View style={[styles.composer, { backgroundColor: colors.background, borderTopColor: colors.outlineVariant }]}>
            <TextInput
              mode="outlined"
              placeholder="Ask a health question…"
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={() => send(draft)}
              editable={ready}
              style={[styles.flex, { backgroundColor: colors.surface }]}
              outlineStyle={{ borderRadius: radius.xl }}
              dense
            />
            <IconButton
              icon="send"
              mode="contained"
              containerColor={colors.primary}
              iconColor={colors.onPrimary}
              disabled={!draft.trim() || !ready || sending}
              onPress={() => send(draft)}
              accessibilityLabel="Send"
            />
          </View>
        </KeyboardAvoidingView>
      </Screen>

      <Portal>
        <Dialog visible={history !== null} onDismiss={() => setHistory(null)}>
          <Dialog.Title>Your conversations</Dialog.Title>
          <Dialog.ScrollArea style={styles.historyArea}>
            <ScrollView>
              {history?.length ? (
                history.map((c, i) => (
                  <View key={c.id}>
                    {i ? <Divider /> : null}
                    <List.Item
                      title={c.title || 'Conversation'}
                      description={new Date(c.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      left={(p) => <List.Icon {...p} icon="message-text-outline" />}
                      onPress={() => openConversation(c)}
                    />
                  </View>
                ))
              ) : (
                <Text variant="bodyMedium" style={{ padding: spacing.lg }}>
                  No conversations yet.
                </Text>
              )}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={newChat}>New conversation</Button>
            <Button onPress={() => setHistory(null)}>Close</Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={reporting !== null} onDismiss={() => setReporting(null)}>
          <Dialog.Title>Report this answer</Dialog.Title>
          <Dialog.Content>
            <RadioButton.Group value={reportType} onValueChange={(v) => setReportType(v as ReportType)}>
              {REPORT_TYPES.map((r) => (
                <RadioButton.Item key={r.value} label={r.label} value={r.value} />
              ))}
            </RadioButton.Group>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setReporting(null)}>Cancel</Button>
            <Button onPress={sendReport}>Report</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={3000}>
        {snack ?? ''}
      </Snackbar>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row' },
  thread: { padding: spacing.lg, gap: spacing.md },
  bubble: { padding: spacing.md, borderRadius: radius.lg, maxWidth: '85%' },
  user: { alignSelf: 'flex-end', borderBottomRightRadius: radius.sm },
  assistantRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  assistant: { flexShrink: 1, borderWidth: 1, borderTopLeftRadius: radius.sm, gap: spacing.sm },
  botAvatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sources: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.xs },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  feedback: { flexDirection: 'row', justifyContent: 'flex-end', marginVertical: -spacing.sm, marginRight: -spacing.sm },
  prompts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  historyArea: { maxHeight: 360, paddingHorizontal: 0 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
