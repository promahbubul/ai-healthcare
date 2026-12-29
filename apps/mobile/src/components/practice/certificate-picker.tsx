import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, IconButton, Text } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { canUseCamera, formatBytes, MAX_CERT_MB, pickCertificateFile, PickError, takeCertificatePhoto, type PickedFile } from '@/lib/credential-upload';
import { radius, spacing } from '@/theme';

/** Choose a paper (the BMDC certificate by default): a photo from the camera, or a PDF/JPG/PNG file. */
export function CertificatePicker({
  value,
  onChange,
  error,
  disabled,
  title = 'BMDC registration certificate',
  hint = 'A clear photo or PDF where your name and registration number can be read.',
  icon = 'file-certificate-outline',
}: {
  value: PickedFile | null;
  onChange: (f: PickedFile | null) => void;
  /** shown under the box, e.g. "Add your certificate" */
  error?: string | null;
  disabled?: boolean;
  title?: string;
  hint?: string;
  icon?: IconName;
}) {
  const { colors } = useAppTheme();
  const [pickError, setPickError] = useState<string | null>(null);

  const pick = async (how: () => Promise<PickedFile | null>) => {
    setPickError(null);
    try {
      const f = await how();
      if (f) onChange(f);
    } catch (e) {
      setPickError(e instanceof PickError ? e.message : 'Could not open this file. Try another one.');
    }
  };

  const shownError = pickError ?? error ?? null;

  return (
    <View>
      <View
        style={[
          styles.box,
          { borderColor: shownError ? colors.error : colors.outlineVariant, backgroundColor: colors.surface },
          !value && styles.dashed,
        ]}>
        {value ? (
          <View style={styles.row}>
            {value.mimeType === 'application/pdf' ? (
              <View style={[styles.thumb, styles.center, { backgroundColor: colors.surfaceVariant }]}>
                <Icon name="file-pdf-box" size={30} color={colors.error} />
              </View>
            ) : (
              <Image source={{ uri: value.uri }} style={[styles.thumb, { backgroundColor: colors.surfaceVariant }]} contentFit="cover" />
            )}
            <View style={styles.flex}>
              <Text variant="bodyMedium" numberOfLines={1} style={styles.bold}>
                {value.name}
              </Text>
              <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                {value.mimeType === 'application/pdf' ? 'PDF' : 'Photo'} · {formatBytes(value.sizeBytes)}
              </Text>
            </View>
            <IconButton icon="close" accessibilityLabel="Remove file" disabled={disabled} onPress={() => onChange(null)} />
          </View>
        ) : (
          <View style={styles.empty}>
            <Icon name={icon} size={28} color={colors.primary} />
            <Text variant="bodyMedium" style={[styles.bold, styles.centerText]}>
              {title}
            </Text>
            <Text variant="bodySmall" style={[styles.centerText, { color: colors.onSurfaceVariant }]}>
              {hint} PDF, JPG or PNG, up to {MAX_CERT_MB} MB.
            </Text>
          </View>
        )}
        <View style={styles.buttons}>
          {canUseCamera ? (
            <Button mode="outlined" icon="camera-outline" compact disabled={disabled} onPress={() => void pick(takeCertificatePhoto)}>
              Take photo
            </Button>
          ) : null}
          <Button mode="outlined" icon="paperclip" compact disabled={disabled} onPress={() => void pick(pickCertificateFile)}>
            {value ? 'Choose another' : 'Choose file'}
          </Button>
        </View>
      </View>
      {shownError ? <HelperText type="error">{shownError}</HelperText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  box: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  dashed: { borderStyle: 'dashed' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { width: 56, height: 56, borderRadius: radius.sm },
  empty: { alignItems: 'center', gap: spacing.xs },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
