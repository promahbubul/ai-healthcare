import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Divider, Text } from 'react-native-paper';

import { AiConsentCard } from '@/components/ai-consent-card';
import { Icon } from '@/components/icon';
import { Bullets, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill, type Tone } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { needsAiConsent } from '@/lib/api/ai';
import { errorMessage } from '@/lib/api/client';
import { useLocalize } from '@/lib/localize';
import { recordTools, type LabFlag, type ReportExplanation } from '@/lib/record-tools';
import { useRecords } from '@/lib/records-store';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

const FLAG: Record<LabFlag, { tone: Tone; label: string }> = {
  LOW: { tone: 'warning', label: 'Low' },
  HIGH: { tone: 'warning', label: 'High' },
  ABNORMAL: { tone: 'warning', label: 'Outside range' },
  NORMAL: { tone: 'good', label: 'In range' },
  UNKNOWN: { tone: 'neutral', label: 'No range printed' },
};

/** A lab report explained in plain words by AI, from the file itself. */
export default function ReportExplanationScreen() {
  const { colors } = useAppTheme();
  const { language } = useLocalize();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { records } = useRecords();
  const record = records.find((r) => r.id === id);
  const kept = useRequest(recordTools.explanation, { auto: [id], deps: [id] });
  const [fresh, setFresh] = useState<ReportExplanation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const explain = async (refresh = false) => {
    setBusy(true);
    setError(null);
    try {
      setFresh(await recordTools.explain(id, language, refresh));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const data = fresh ?? kept.data;
  const otherLanguage = data && data.language !== (language === 'bn' ? 'BN' : 'EN');

  if (kept.loading || busy) {
    return (
      <SubScreen>
        <LoadingState label={busy ? 'Reading your report… this can take a minute' : 'Loading…'} />
      </SubScreen>
    );
  }

  const errorView = needsAiConsent(error) ? (
    <AiConsentCard onAccepted={() => void explain()} />
  ) : error ? (
    <ErrorNotice message={errorMessage(error)} onRetry={() => void explain()} />
  ) : kept.error ? (
    <ErrorNotice message={kept.error} onRetry={() => kept.run(id)} />
  ) : null;

  if (!data) {
    return (
      <SubScreen
        footer={
          <Button mode="contained" icon="robot-outline" onPress={() => void explain()} disabled={record?.status !== 'AVAILABLE'}>
            Explain with AI
          </Button>
        }>
        <View style={styles.intro}>
          <Icon name="file-document-outline" size={40} color={colors.primary} />
          <Text variant="titleMedium" style={styles.bold}>
            {record?.title ?? 'Lab report'}
          </Text>
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            AI reads your report and explains each result in simple words: what it measures, and whether it is inside the
            range printed on the report. It does not diagnose. Your doctor interprets the results with your history.
          </Text>
        </View>
        {errorView}
      </SubScreen>
    );
  }

  return (
    <SubScreen
      footer={
        <Button mode="outlined" icon="refresh" onPress={() => void explain(true)}>
          {otherLanguage ? (language === 'bn' ? 'Explain in Bangla' : 'Explain in English') : 'Read the report again'}
        </Button>
      }>
      {errorView}

      {data.seeDoctorSoon && data.urgentNote ? (
        <View style={[styles.banner, { backgroundColor: colors.criticalContainer }]} accessibilityRole="alert">
          <Icon name="alert-octagon" size={24} color={colors.onCritical} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onCritical }]}>
            {data.urgentNote}
          </Text>
        </View>
      ) : null}

      {!data.isLabReport ? (
        <View style={[styles.banner, { backgroundColor: colors.warningContainer }]}>
          <Icon name="file-question-outline" size={22} color={colors.onWarning} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onWarning }]}>
            This does not look like a lab test report, so there are no results to explain. {data.summary}
          </Text>
        </View>
      ) : null}

      {data.isLabReport && data.legibility !== 'CLEAR' ? (
        <View style={[styles.banner, { backgroundColor: colors.warningContainer }]}>
          <Icon name="image-off-outline" size={22} color={colors.onWarning} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onWarning }]}>
            {data.legibility === 'UNREADABLE'
              ? 'The report could not be read. Try a clearer photo or the PDF from the lab.'
              : 'Parts of the report were hard to read, so some results may be missing. Check against the paper.'}
          </Text>
        </View>
      ) : null}

      {data.isLabReport && data.summary ? (
        <Group label="In short">
          <Card.Content>
            <Text variant="bodyLarge">{data.summary}</Text>
          </Card.Content>
        </Group>
      ) : null}

      {data.tests.length ? (
        <Group label={`Results (${data.tests.length})`}>
          {data.tests.map((t, i) => (
            <View key={`${t.name}-${i}`}>
              {i ? <Divider /> : null}
              <View style={styles.test}>
                <View style={styles.testHead}>
                  <Text variant="titleSmall" style={[styles.flex, styles.bold]}>
                    {t.name}
                  </Text>
                  <StatusPill tone={FLAG[t.flag].tone} label={FLAG[t.flag].label} />
                </View>
                <Text variant="bodyLarge">
                  {t.value} {t.unit}
                  {t.referenceRange ? (
                    <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                      {'   '}range {t.referenceRange}
                    </Text>
                  ) : null}
                </Text>
                {t.meaning ? (
                  <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                    {t.meaning}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </Group>
      ) : null}

      {data.questionsForDoctor.length ? (
        <Group label="Questions to ask your doctor">
          <Card.Content>
            <Bullets items={data.questionsForDoctor} icon="comment-question-outline" />
          </Card.Content>
        </Group>
      ) : null}

      <View style={[styles.banner, { backgroundColor: colors.tertiaryContainer }]}>
        <Icon name="robot-outline" size={20} color={colors.onTertiaryContainer} />
        <Text variant="bodySmall" style={[styles.flex, { color: colors.onTertiaryContainer }]}>
          Explained by AI on {new Date(data.explainedAt).toLocaleDateString('en-GB')}. It can make mistakes: check the values
          against your report. {data.disclaimer}
        </Text>
      </View>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  intro: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md },
  test: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs },
  testHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
