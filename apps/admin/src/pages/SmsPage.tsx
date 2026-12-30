import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import SmsOutlinedIcon from '@mui/icons-material/SmsOutlined';
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';

import { useSaveSms, useSms, useTestSms } from '@/api/queries';
import type { SmsGateway, SmsMode, SmsPair, SmsSettings } from '@/api/types';
import { PageHeader, QueryState } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { useToast } from '@/components/useToast';
import { fmtDateTime } from '@/theme';

/**
 * Starting points for common Bangladeshi gateways. Their APIs change: check every field
 * against the gateway's own documentation before switching SMS on.
 */
const PRESETS: { id: string; label: string; gateway: Partial<SmsGateway> }[] = [
  { id: 'custom', label: 'Custom (fill in yourself)', gateway: {} },
  {
    id: 'bulksmsbd',
    label: 'BulkSMSBD',
    gateway: {
      provider: 'BulkSMSBD',
      method: 'GET',
      url: 'http://bulksmsbd.net/api/smsapi',
      bodyType: 'FORM',
      params: [
        { name: 'api_key', value: '{apiKey}' },
        { name: 'type', value: 'text' },
        { name: 'number', value: '{to}' },
        { name: 'senderid', value: '{senderId}' },
        { name: 'message', value: '{message}' },
      ],
      headers: [],
      phoneFormat: 'COUNTRY',
      successContains: '202',
    },
  },
  {
    id: 'alpha',
    label: 'Alpha SMS (sms.net.bd)',
    gateway: {
      provider: 'Alpha SMS',
      method: 'POST',
      url: 'https://api.sms.net.bd/sendsms',
      bodyType: 'FORM',
      params: [
        { name: 'api_key', value: '{apiKey}' },
        { name: 'msg', value: '{message}' },
        { name: 'to', value: '{to}' },
      ],
      headers: [],
      phoneFormat: 'COUNTRY',
      successContains: '"error":0',
    },
  },
  {
    id: 'sslwireless',
    label: 'SSL Wireless (ISMS)',
    gateway: {
      provider: 'SSL Wireless',
      method: 'POST',
      url: 'https://smsplus.sslwireless.com/api/v3/send-sms',
      bodyType: 'JSON',
      params: [
        { name: 'api_token', value: '{apiKey}' },
        { name: 'sid', value: '{senderId}' },
        { name: 'msisdn', value: '{to}' },
        { name: 'sms', value: '{message}' },
        { name: 'csms_id', value: '{id}' },
      ],
      headers: [],
      phoneFormat: 'COUNTRY',
      successContains: 'SUCCESS',
    },
  },
];

const PLACEHOLDERS = [
  { key: '{to}', help: 'the phone number' },
  { key: '{message}', help: 'the text with the code' },
  { key: '{apiKey}', help: 'the API key below' },
  { key: '{apiSecret}', help: 'the API secret below' },
  { key: '{senderId}', help: 'the sender ID below' },
  { key: '{id}', help: 'a new unique id for each message' },
];

type Form = SmsGateway & { mode: SmsMode; apiKey: string; apiSecret: string; clearApiSecret: boolean };

const toForm = (s: SmsSettings): Form => ({
  mode: s.mode,
  provider: s.provider,
  method: s.method,
  url: s.url,
  bodyType: s.bodyType,
  params: s.params,
  headers: s.headers,
  phoneFormat: s.phoneFormat,
  senderId: s.senderId,
  successContains: s.successContains,
  template: s.template,
  apiKey: '',
  apiSecret: '',
  clearApiSecret: false,
});

/** a GSM text fits 160 characters per SMS; any Bangla makes it Unicode, 70 */
function smsLength(text: string) {
  const sample = text.replace('{code}', '482913').replace('{minutes}', '10');
  const unicode = /[^\u0000-\u007f]/.test(sample);
  const single = unicode ? 70 : 160;
  const parts = sample.length <= single ? 1 : Math.ceil(sample.length / (unicode ? 67 : 153));
  return { sample, chars: sample.length, parts, unicode };
}

function PairsEditor({ label, rows, onChange, addLabel }: { label: string; rows: SmsPair[]; onChange: (r: SmsPair[]) => void; addLabel: string }) {
  const set = (i: number, patch: Partial<SmsPair>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{label}</Typography>
      {rows.map((r, i) => (
        <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <TextField size="small" label="Name" value={r.name} onChange={(e) => set(i, { name: e.target.value })} sx={{ width: 180 }} />
          <TextField size="small" label="Value" value={r.value} onChange={(e) => set(i, { value: e.target.value })} sx={{ flexGrow: 1 }} />
          <Tooltip title="Remove">
            <IconButton aria-label={`Remove ${r.name || 'row'}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
              <DeleteOutlineIcon />
            </IconButton>
          </Tooltip>
        </Stack>
      ))}
      <Box>
        <Button size="small" startIcon={<AddIcon />} onClick={() => onChange([...rows, { name: '', value: '' }])}>
          {addLabel}
        </Button>
      </Box>
    </Stack>
  );
}

function TestCard({ configured }: { configured: boolean }) {
  const test = useTestSms();
  const [phone, setPhone] = useState('+8801');
  const valid = /^\+8801\d{9}$/.test(phone.trim());
  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 2 }}>
        <Typography variant="h6" component="h2">
          Send a test message
        </Typography>
        <Typography color="text.secondary">
          Sends one SMS with the saved settings, in either mode, and shows what the gateway answered. Save first; each test costs one SMS.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'flex-start' } }}>
          <TextField
            label="Your phone number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={phone.length > 5 && !valid}
            helperText={phone.length > 5 && !valid ? 'e.g. +8801712345678' : ' '}
            sx={{ minWidth: 240 }}
          />
          <Button
            variant="outlined"
            startIcon={<SendOutlinedIcon />}
            disabled={!valid || !configured}
            loading={test.isPending}
            onClick={() => test.mutate(phone.trim())}
            sx={{ mt: { sm: 1 } }}>
            Send test SMS
          </Button>
        </Stack>
        {test.error ? <Alert severity="error">{test.error.message}</Alert> : null}
        {test.data ? (
          <Alert severity={test.data.ok ? 'success' : 'error'}>
            <AlertTitle>{test.data.ok ? 'The gateway accepted the message' : 'The gateway did not accept the message'}</AlertTitle>
            {test.data.status !== null ? `HTTP ${test.data.status}. ` : ''}
            {test.data.response ? (
              <Box component="code" sx={{ display: 'block', mt: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'monospace' }}>
                {test.data.response}
              </Box>
            ) : null}
            {test.data.ok ? 'Check that it arrived on the phone, then switch SMS on.' : ''}
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function SmsPage() {
  const q = useSms();
  const save = useSaveSms();
  const [toast, notify] = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [preset, setPreset] = useState('custom');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.data) setForm(toForm(q.data));
  }, [q.data]);

  const s = q.data;
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const len = form ? smsLength(form.template) : null;
  const templateOk = !!form && form.template.includes('{code}') && form.template.trim().length >= 10;
  const urlOk = !!form && /^https?:\/\/\S+$/.test(form.url.trim());

  return (
    <>
      <PageHeader
        title="SMS & phone codes"
        subtitle="How sign-up codes reach a phone number. Until a gateway is bought and switched on, numbers are verified with a fixed test code."
      />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        {s && form ? (
          <Stack spacing={2.5}>
            {s.mode === 'TEST' ? (
              <Alert severity="warning" icon={<SmsOutlinedIcon />}>
                <AlertTitle>Test mode: no SMS is sent</AlertTitle>
                New users verify their number with the code <strong>{s.testCode}</strong>, which the app shows them. Anyone can verify any
                number this way, and password reset by SMS is off. Set up a gateway below, send a test message, then switch SMS on.
              </Alert>
            ) : (
              <Alert severity="success" icon={<SmsOutlinedIcon />}>
                <AlertTitle>SMS is on</AlertTitle>
                Codes go to the phone number through {s.provider || 'the gateway'}. The test code no longer works.
              </Alert>
            )}

            <Card>
              <CardContent sx={{ display: 'grid', gap: 2.5 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="h6" component="h2">
                    Gateway
                  </Typography>
                  <TextField
                    select
                    size="small"
                    label="Start from"
                    value={preset}
                    onChange={(e) => {
                      setPreset(e.target.value);
                      const p = PRESETS.find((x) => x.id === e.target.value);
                      if (p) set(p.gateway);
                    }}
                    sx={{ minWidth: 240 }}>
                    {PRESETS.map((p) => (
                      <MenuItem key={p.id} value={p.id}>
                        {p.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>
                {preset !== 'custom' ? (
                  <Alert severity="info" variant="outlined">
                    A starting point only. Check every field against your gateway’s API documentation; gateways change their APIs.
                  </Alert>
                ) : null}

                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { md: '1fr 1fr' } }}>
                  <TextField label="Gateway name" value={form.provider} onChange={(e) => set({ provider: e.target.value })} helperText="For you, e.g. BulkSMSBD" />
                  <TextField label="Sender ID" value={form.senderId} onChange={(e) => set({ senderId: e.target.value })} helperText="The name or number the SMS comes from, as the gateway gave it" />
                </Box>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                  <TextField select label="Method" value={form.method} onChange={(e) => set({ method: e.target.value as Form['method'] })} sx={{ minWidth: 120 }}>
                    <MenuItem value="GET">GET</MenuItem>
                    <MenuItem value="POST">POST</MenuItem>
                  </TextField>
                  <TextField
                    label="API address (URL)"
                    value={form.url}
                    onChange={(e) => set({ url: e.target.value })}
                    error={!urlOk}
                    helperText={!urlOk ? 'Starts with https:// (or http://)' : form.url.startsWith('http://') ? 'Not encrypted: prefer https if the gateway offers it' : ' '}
                    sx={{ flexGrow: 1 }}
                  />
                  {form.method === 'POST' ? (
                    <TextField select label="Send as" value={form.bodyType} onChange={(e) => set({ bodyType: e.target.value as Form['bodyType'] })} sx={{ minWidth: 140 }}>
                      <MenuItem value="FORM">Form</MenuItem>
                      <MenuItem value="JSON">JSON</MenuItem>
                    </TextField>
                  ) : null}
                </Stack>

                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center', rowGap: 1 }}>
                  <Typography variant="body2">Placeholders:</Typography>
                  {PLACEHOLDERS.map((p) => (
                    <Tooltip key={p.key} title={p.help}>
                      <Chip size="small" label={p.key} sx={{ fontFamily: 'monospace' }} />
                    </Tooltip>
                  ))}
                </Stack>
                <PairsEditor label="Parameters" rows={form.params} onChange={(params) => set({ params })} addLabel="Add parameter" />
                <PairsEditor label="Headers (optional)" rows={form.headers} onChange={(headers) => set({ headers })} addLabel="Add header" />

                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { md: '1fr 1fr' } }}>
                  <TextField
                    label="API key"
                    type="password"
                    autoComplete="new-password"
                    value={form.apiKey}
                    onChange={(e) => set({ apiKey: e.target.value })}
                    placeholder={s.hasApiKey ? 'Saved: leave empty to keep it' : ''}
                    slotProps={{ inputLabel: { shrink: true } }}
                    helperText={s.hasApiKey ? 'A key is saved (stored encrypted, never shown). Type a new one to replace it.' : 'From your gateway account. Stored encrypted.'}
                  />
                  <Stack>
                    <TextField
                      label="API secret / password (if the gateway uses one)"
                      type="password"
                      autoComplete="new-password"
                      value={form.apiSecret}
                      onChange={(e) => set({ apiSecret: e.target.value, clearApiSecret: false })}
                      placeholder={s.hasApiSecret && !form.clearApiSecret ? 'Saved: leave empty to keep it' : ''}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    {s.hasApiSecret ? (
                      <FormControlLabel
                        control={<Checkbox size="small" checked={form.clearApiSecret} onChange={(e) => set({ clearApiSecret: e.target.checked, apiSecret: '' })} />}
                        label="Remove the saved secret"
                      />
                    ) : null}
                  </Stack>
                  <TextField select label="Phone number format" value={form.phoneFormat} onChange={(e) => set({ phoneFormat: e.target.value as Form['phoneFormat'] })}>
                    <MenuItem value="COUNTRY">8801712345678</MenuItem>
                    <MenuItem value="LOCAL">01712345678</MenuItem>
                    <MenuItem value="E164">+8801712345678</MenuItem>
                  </TextField>
                  <TextField
                    label="Sent when the answer contains (optional)"
                    value={form.successContains}
                    onChange={(e) => set({ successContains: e.target.value })}
                    helperText="Some gateways answer 200 even on errors; put their success text here"
                  />
                </Box>

                <Stack spacing={1}>
                  <TextField
                    label="Message"
                    multiline
                    minRows={2}
                    value={form.template}
                    onChange={(e) => set({ template: e.target.value })}
                    error={!templateOk}
                    helperText={
                      !templateOk
                        ? 'Must contain {code}'
                        : `${len!.chars} characters · ${len!.parts} SMS${len!.unicode ? ' (Bangla is Unicode: 70 characters per SMS)' : ''}. {code} and {minutes} are filled in.`
                    }
                  />
                  <Typography variant="body2" color="text.secondary">
                    Preview: {len?.sample}
                  </Typography>
                </Stack>

                <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
                  <FormControlLabel
                    control={<Switch checked={form.mode === 'SMS'} onChange={(e) => set({ mode: e.target.checked ? 'SMS' : 'TEST' })} />}
                    label={form.mode === 'SMS' ? 'Send codes by SMS' : 'Test mode (fixed code, nothing sent)'}
                  />
                  <Typography variant="body2" color="text.secondary">
                    Switch on only after a test message arrived. You can switch back to test mode at any time.
                  </Typography>
                </Box>

                {error ? <Alert severity="error">{error}</Alert> : null}
                <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                  {s.updatedAt ? (
                    <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1 }}>
                      Last change {fmtDateTime(s.updatedAt)} by {s.updatedBy?.fullName ?? 'staff'}
                    </Typography>
                  ) : null}
                  <Button onClick={() => setForm(toForm(s))}>Undo changes</Button>
                  <Button variant="contained" disabled={!templateOk || !urlOk} onClick={() => setConfirm(true)}>
                    Save
                  </Button>
                </Stack>
              </CardContent>
            </Card>

            <TestCard configured={s.configured} />
          </Stack>
        ) : null}
      </QueryState>
      <ReasonDialog
        open={confirm}
        title={form?.mode === 'SMS' && s?.mode !== 'SMS' ? 'Switch SMS on?' : 'Save SMS settings?'}
        description={
          form?.mode === 'SMS' && s?.mode !== 'SMS'
            ? 'From now on sign-up codes go to the phone number by SMS and the test code stops working. Each code costs one SMS.'
            : form?.mode === 'TEST' && s?.mode === 'SMS'
              ? 'Back to test mode: no SMS is sent and anyone can verify a number with the test code.'
              : 'The new settings apply to the next code sent.'
        }
        actionLabel="Save"
        onClose={() => setConfirm(false)}
        onSubmit={async (reason) => {
          setError(null);
          try {
            const { apiKey, apiSecret, clearApiSecret, ...rest } = form!;
            await save.mutateAsync({
              ...rest,
              params: rest.params.filter((p) => p.name.trim()),
              headers: rest.headers.filter((h) => h.name.trim()),
              ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
              ...(apiSecret.trim() ? { apiSecret: apiSecret.trim() } : {}),
              ...(clearApiSecret ? { clearApiSecret: true } : {}),
              reason,
            });
            notify('SMS settings saved');
          } catch (e) {
            setError((e as Error).message);
            throw e;
          }
        }}
      />
      {toast}
    </>
  );
}
