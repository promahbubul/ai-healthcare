import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import PhoneIphoneOutlinedIcon from '@mui/icons-material/PhoneIphoneOutlined';
import SmsOutlinedIcon from '@mui/icons-material/SmsOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';

import { USE_MOCK_API } from '@/api/client';
import { useSaveTemplate, useTemplates } from '@/api/queries';
import type { Channel, NotificationTemplate } from '@/api/types';
import { PageHeader, QueryState } from '@/components/common';
import { useToast } from '@/components/useToast';
import { fmtDateTime } from '@/theme';

const CHANNEL: Record<Channel, { label: string; icon: React.ReactElement }> = {
  push: { label: 'Push', icon: <PhoneIphoneOutlinedIcon /> },
  sms: { label: 'SMS', icon: <SmsOutlinedIcon /> },
  email: { label: 'Email', icon: <EmailOutlinedIcon /> },
};

/** sample values for the preview */
const SAMPLE: Record<string, string> = {
  code: '482913',
  minutes: '5',
  doctor: 'Dr. Nasrin Sultana',
  time: '29 Dec, 7:00 PM',
  name: 'Dr. Farhana Islam',
  medicine: 'Metformin',
  dose: '500 mg',
};

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);
const fill = (text: string) => text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => SAMPLE[k] ?? `{{${k}}}`);

/** GSM-7 SMS: 160 chars (153 per part when split); any Bangla makes it Unicode: 70 (67 per part) */
function smsParts(text: string) {
  const unicode = /[^\u0000-\u007f]/.test(text);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  const n = text.length;
  return { chars: n, parts: n <= single ? 1 : Math.ceil(n / multi), unicode };
}

function TemplateDialog({ t, onClose, onSaved }: { t: NotificationTemplate | null; onClose: () => void; onSaved: (m: string) => void }) {
  const save = useSaveTemplate();
  const [en, setEn] = useState('');
  const [bn, setBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [reason, setReason] = useState('');
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (t) {
      setEn(t.bodyEn);
      setBn(t.bodyBn);
      setTitleEn(t.titleEn ?? '');
      setTitleBn(t.titleBn ?? '');
      setReason('');
      setActive(t.active);
      setError(null);
    }
  }, [t]);

  if (!t) return null;
  const unknownEn = placeholders(en).filter((p) => !t.variables.includes(p));
  const unknownBn = placeholders(bn).filter((p) => !t.variables.includes(p));
  const missingBn = t.variables.filter((v) => placeholders(en).includes(v) && !placeholders(bn).includes(v));
  // with the API a push has a title, Bangla is optional (English is sent instead) and a reason is logged
  const hasTitles = t.titleEn !== undefined;
  const bnOptional = !USE_MOCK_API;
  const bnHalf = hasTitles && !!titleBn.trim() !== !!bn.trim();
  const invalid =
    !en.trim() ||
    (!bnOptional && !bn.trim()) ||
    unknownEn.length > 0 ||
    unknownBn.length > 0 ||
    (hasTitles && titleEn.trim().length < 2) ||
    bnHalf ||
    (!USE_MOCK_API && reason.trim().length < 3);

  const counter = (text: string) => {
    if (t.channel !== 'sms') return `${text.length} characters`;
    const s = smsParts(fill(text));
    return `${s.chars} characters with sample values · ${s.parts} SMS ${s.parts > 1 ? 'parts' : 'part'}${s.unicode ? ' (Unicode)' : ''}`;
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>
        {t.name} <Typography component="span" color="text.secondary">({t.key})</Typography>
      </DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2">Placeholders you can use:</Typography>
          {t.variables.map((v) => (
            <Chip key={v} size="small" label={`{{${v}}}`} sx={{ fontFamily: 'monospace' }} />
          ))}
        </Stack>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { md: '1fr 1fr' } }}>
          {[
            { label: 'English', value: en, set: setEn, unknown: unknownEn, title: titleEn, setTitle: setTitleEn, optional: false },
            { label: 'বাংলা', value: bn, set: setBn, unknown: unknownBn, title: titleBn, setTitle: setTitleBn, optional: bnOptional },
          ].map((f) => (
            <Stack key={f.label} spacing={1}>
              {hasTitles ? (
                <TextField
                  label={`${f.label} title`}
                  value={f.title}
                  onChange={(e) => f.setTitle(e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 150 } }}
                  helperText={f.optional ? 'Leave both Bangla fields empty to send the English text' : ' '}
                />
              ) : null}
              <TextField
                label={f.label}
                multiline
                minRows={3}
                value={f.value}
                onChange={(e) => f.set(e.target.value)}
                error={(!f.optional && !f.value.trim()) || f.unknown.length > 0}
                helperText={
                  !f.value.trim() ? (f.optional ? 'Optional' : 'Required') : f.unknown.length ? `Unknown placeholder: {{${f.unknown[0]}}}` : counter(f.value)
                }
              />
              <Box sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Preview
                </Typography>
                <Typography variant="body2">{fill(f.value) || '—'}</Typography>
              </Box>
            </Stack>
          ))}
        </Box>
        {missingBn.length ? <Alert severity="warning">The Bangla text is missing {missingBn.map((v) => `{{${v}}}`).join(', ')}, which the English text uses.</Alert> : null}
        {t.key === 'auth.otp' ? <Alert severity="info">Keep "do not share" in the OTP message. Never put links in OTP SMS.</Alert> : null}
        {bnHalf ? <Alert severity="warning">Write both the Bangla title and text, or leave both empty.</Alert> : null}
        <FormControlLabel
          control={<Switch checked={active} disabled={t.required} onChange={(e) => setActive(e.target.checked)} />}
          label={t.required ? 'Security notice: always sent' : 'Send this notification'}
        />
        {USE_MOCK_API ? null : (
          <TextField label="Reason (saved in the audit log)" value={reason} onChange={(e) => setReason(e.target.value)} helperText="At least 3 characters" />
        )}
        {error ? <Alert severity="error">{error}</Alert> : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={invalid}
          loading={save.isPending}
          onClick={async () => {
            setError(null);
            try {
              await save.mutateAsync({
                id: t.id,
                bodyEn: en.trim(),
                bodyBn: bn.trim(),
                active,
                ...(hasTitles ? { titleEn: titleEn.trim(), titleBn: titleBn.trim() } : {}),
                ...(USE_MOCK_API ? {} : { reason: reason.trim() }),
              });
              onSaved(`${t.name} saved`);
              onClose();
            } catch (e) {
              setError((e as Error).message);
            }
          }}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function TemplatesPage() {
  const q = useTemplates();
  const [toast, notify] = useToast();
  const [editing, setEditing] = useState<NotificationTemplate | null>(null);

  return (
    <>
      <PageHeader title="Notification templates" subtitle="Text of the push, SMS and email messages, in English and Bangla. Users get the language they chose in the app." />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
          {(q.data ?? []).map((t) => (
            <Card key={t.id} sx={t.active ? undefined : { opacity: 0.75 }}>
              <CardContent sx={{ display: 'grid', gap: 1.5 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Chip size="small" icon={CHANNEL[t.channel].icon} label={CHANNEL[t.channel].label} variant="outlined" />
                  <Typography sx={{ fontWeight: 700, flexGrow: 1 }}>{t.name}</Typography>
                  <Chip size="small" label={t.active ? 'On' : 'Off'} color={t.active ? 'success' : 'default'} variant="outlined" />
                </Stack>
                {t.titleEn ? (
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t.titleEn}
                  </Typography>
                ) : null}
                <Typography variant="body2">{t.bodyEn}</Typography>
                {t.titleBn ? (
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t.titleBn}
                  </Typography>
                ) : null}
                <Typography variant="body2" color={t.bodyBn ? undefined : 'text.secondary'}>
                  {t.bodyBn || 'No Bangla text yet: the English text is sent.'}
                </Typography>
                <Stack direction="row" sx={{ alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1, fontFamily: 'monospace' }}>
                    {t.key} · {t.updatedAt ? `edited ${fmtDateTime(t.updatedAt)} by ${t.updatedBy}` : 'built-in text'}
                  </Typography>
                  <Button size="small" startIcon={<EditOutlinedIcon />} onClick={() => setEditing(t)}>
                    Edit
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Box>
      </QueryState>
      <TemplateDialog t={editing} onClose={() => setEditing(null)} onSaved={notify} />
      {toast}
    </>
  );
}
