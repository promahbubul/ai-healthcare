import { zodResolver } from '@hookform/resolvers/zod';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import GppMaybeOutlinedIcon from '@mui/icons-material/GppMaybeOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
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
  IconButton,
  InputAdornment,
  Slider,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { USE_MOCK_API } from '@/api/client';
import { useFlags, useSaveSettings, useSettings, useUpdateFlag } from '@/api/queries';
import type { FeatureFlag, SystemSettings } from '@/api/types';
import { PageHeader, QueryState } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { useToast } from '@/components/useToast';
import { fmtDateTime } from '@/theme';

const PHASE: Record<1 | 2 | 3, { label: string; color: 'success' | 'info' | 'warning' }> = {
  1: { label: 'Phase 1 · low risk', color: 'success' },
  2: { label: 'Phase 2', color: 'info' },
  3: { label: 'Phase 3 · clinical sign-off', color: 'warning' },
};
const STEPS = [0, 5, 10, 20, 50, 100].map((v) => ({ value: v, label: `${v}%` }));

// ───────── feature flags ─────────

function FlagDialog({ flag, onClose, onSaved }: { flag: FeatureFlag | null; onClose: () => void; onSaved: (m: string) => void }) {
  const update = useUpdateFlag();
  const [enabled, setEnabled] = useState(false);
  const [rollout, setRollout] = useState(0);
  const [signOff, setSignOff] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (flag) {
      setEnabled(flag.enabled);
      setRollout(flag.rolloutPercent);
      setSignOff('');
      setReason('');
      setError(null);
    }
  }, [flag]);

  if (!flag) return null;
  const needsSignOff = flag.requiresSignOff && !flag.signedOffBy && enabled;
  const reasonOk = reason.trim().length >= 10;
  const unchanged = enabled === flag.enabled && rollout === flag.rolloutPercent;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{flag.name}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2.5, pt: '8px !important' }}>
        <Typography color="text.secondary">{flag.description}</Typography>
        <FormControlLabel control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />} label={enabled ? 'On' : 'Off'} />
        {enabled && USE_MOCK_API ? (
          <Box sx={{ px: 1 }}>
            <Typography variant="body2" gutterBottom>
              Show to {rollout}% of users
            </Typography>
            <Slider value={rollout} onChange={(_e, v) => setRollout(v as number)} step={null} marks={STEPS} min={0} max={100} aria-label="Rollout percentage" />
            <Typography variant="caption" color="text.secondary">
              Start small for AI features, watch AI incidents, then widen.
            </Typography>
          </Box>
        ) : null}
        {flag.requiresSignOff ? (
          flag.signedOffBy ? (
            <Alert severity="success" icon={<VerifiedOutlinedIcon />}>
              Clinical sign-off: {flag.signedOffBy}
            </Alert>
          ) : (
            <Stack spacing={1}>
              <Alert severity="warning" icon={<GppMaybeOutlinedIcon />}>
                Phase 3 (readme §4.16): turn on only after clinician panel review, test-case validation and safety sign-off.
              </Alert>
              {enabled ? (
                <TextField
                  label="Signed off by (panel and date)"
                  placeholder="e.g. Clinician panel, 20 Dec 2026"
                  value={signOff}
                  onChange={(e) => setSignOff(e.target.value)}
                  error={needsSignOff && signOff.trim().length < 5}
                  helperText="Required to turn this feature on"
                />
              ) : null}
            </Stack>
          )
        ) : null}
        <TextField
          label="Reason (saved in the audit log)"
          multiline
          minRows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          helperText={reasonOk ? ' ' : 'At least 10 characters'}
        />
        {error ? <Alert severity="error">{error}</Alert> : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={unchanged || !reasonOk || (needsSignOff && signOff.trim().length < 5)}
          loading={update.isPending}
          onClick={async () => {
            setError(null);
            try {
              const f = await update.mutateAsync({ key: flag.key, enabled, rolloutPercent: enabled ? rollout : 0, signedOffBy: signOff || undefined, reason });
              onSaved(`${f.name}: ${f.enabled ? (USE_MOCK_API ? `on for ${f.rolloutPercent}%` : 'on') : 'off'}`);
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

function FlagsTab({ notify }: { notify: (m: string) => void }) {
  const q = useFlags();
  const [editing, setEditing] = useState<FeatureFlag | null>(null);
  return (
    <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
      <Card>
        <Box sx={{ overflowX: 'auto' }}>
          <Table aria-label="Feature flags">
            <TableHead>
              <TableRow>
                <TableCell>Feature</TableCell>
                <TableCell>Rollout stage</TableCell>
                <TableCell>State</TableCell>
                <TableCell>Last change</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {(q.data ?? []).map((f) => (
                <TableRow key={f.key} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {f.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                      {f.key}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {f.phase ? <Chip size="small" variant="outlined" color={PHASE[f.phase].color} label={PHASE[f.phase].label} /> : <Typography variant="body2" color="text.secondary">App feature</Typography>}
                    {f.requiresSignOff ? (
                      <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }} color={f.signedOffBy ? 'success.main' : 'warning.main'}>
                        {f.signedOffBy ? `Signed off: ${f.signedOffBy}` : 'No sign-off yet'}
                      </Typography>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={f.enabled ? (USE_MOCK_API ? `On · ${f.rolloutPercent}%` : 'On') : 'Off'} color={f.enabled ? 'success' : 'default'} variant={f.enabled ? 'filled' : 'outlined'} />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{f.updatedAt ? fmtDateTime(f.updatedAt) : 'Never changed'}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {f.updatedBy}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Change">
                      <IconButton onClick={() => setEditing(f)} aria-label={`Change ${f.name}`}>
                        <EditOutlinedIcon />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Card>
      <FlagDialog flag={editing} onClose={() => setEditing(null)} onSaved={notify} />
    </QueryState>
  );
}

// ───────── system settings ─────────

const settingsSchema = z.object({
  cancellationWindowHours: z.number({ error: 'Enter a number' }).int().min(0).max(72, 'At most 72 hours'),
  otpExpiryMinutes: z.number({ error: 'Enter a number' }).int().min(2, 'At least 2 minutes').max(15, 'At most 15 minutes'),
  maxUploadMb: z.number({ error: 'Enter a number' }).int().min(1).max(50, 'At most 50 MB'),
  // empty hides it in the apps
  supportEmail: z.union([z.literal(''), z.email('Enter a valid email')]),
  supportPhone: z.union([z.literal(''), z.string().trim().regex(/^\+880\d{9,10}$/, 'Use the +880 format, e.g. +8809600000000')]),
  emergencyHotline: z.string().trim().regex(/^\d{3,5}$/, 'A short number, e.g. 999'),
});

function SettingsTab({ notify }: { notify: (m: string) => void }) {
  const q = useSettings();
  const save = useSaveSettings();
  const [pending, setPending] = useState<SystemSettings | null>(null);
  const { register, handleSubmit, reset, formState } = useForm<SystemSettings>({ resolver: zodResolver(settingsSchema) });

  useEffect(() => {
    if (q.data) reset(q.data);
  }, [q.data, reset]);

  // with the API these are rules the server enforces: shown, changed only with a server update
  const num = (name: keyof SystemSettings, label: string, unit: string, help: string) => (
    <TextField
      {...register(name, { valueAsNumber: true })}
      type="number"
      label={label}
      error={!!formState.errors[name]}
      helperText={formState.errors[name]?.message ?? (USE_MOCK_API ? help : `${help} Set on the server; changes need an update.`)}
      slotProps={{
        input: { endAdornment: <InputAdornment position="end">{unit}</InputAdornment>, readOnly: !USE_MOCK_API },
      }}
    />
  );
  const text = (name: keyof SystemSettings, label: string, help: string) => (
    <TextField {...register(name)} label={label} error={!!formState.errors[name]} helperText={formState.errors[name]?.message ?? help} />
  );

  return (
    <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
      <Card>
        <CardContent component="form" onSubmit={handleSubmit((v) => setPending(v))} noValidate sx={{ display: 'grid', gap: 3 }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { md: '1fr 1fr' } }}>
            {num('cancellationWindowHours', 'Free cancellation until', 'hours before', 'Patients can cancel without a fee until this many hours before the visit.')}
            {num('otpExpiryMinutes', 'Login code expires after', 'minutes', 'Also used in the OTP SMS text.')}
            {num('maxUploadMb', 'Largest medical file upload', 'MB', 'Reports and prescriptions in the patient app.')}
            {text('emergencyHotline', 'Emergency hotline', 'Shown with every emergency warning in the app.')}
            {text('supportEmail', 'Support email', 'Shown in Help & support. Leave empty to hide it.')}
            {text('supportPhone', 'Support phone', 'Shown in Help & support. Leave empty to hide it.')}
          </Box>
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
            <Button disabled={!formState.isDirty} onClick={() => q.data && reset(q.data)}>
              Undo changes
            </Button>
            <Button type="submit" variant="contained" disabled={!formState.isDirty}>
              Save settings
            </Button>
          </Stack>
        </CardContent>
      </Card>
      <ReasonDialog
        open={!!pending}
        title="Save system settings?"
        description="Changes apply to both apps within a few minutes."
        actionLabel="Save"
        onClose={() => setPending(null)}
        onSubmit={async (reason) => {
          const s = await save.mutateAsync({ settings: pending!, reason });
          reset(s);
          notify('Settings saved');
        }}
      />
    </QueryState>
  );
}

export function SettingsPage() {
  const [tab, setTab] = useState<'flags' | 'system'>('flags');
  const [toast, notify] = useToast();
  return (
    <>
      <PageHeader title="Feature flags & settings" subtitle="Turn features on gradually and change app-wide values. Every change needs a reason." />
      <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="flags" label="Feature flags" />
        <Tab value="system" label="System settings" />
      </Tabs>
      {tab === 'flags' ? <FlagsTab notify={notify} /> : <SettingsTab notify={notify} />}
      {toast}
    </>
  );
}
