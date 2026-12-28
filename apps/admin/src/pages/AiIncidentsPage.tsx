import { zodResolver } from '@hookform/resolvers/zod';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import FiberNewOutlinedIcon from '@mui/icons-material/FiberNewOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import ManageSearchOutlinedIcon from '@mui/icons-material/ManageSearchOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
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
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { useIncidents, useUpdateIncident } from '@/api/queries';
import type { AiIncident, IncidentSeverity, IncidentStatus, IncidentType } from '@/api/types';
import { EmptyNote, PageHeader, QueryState, StatusChip } from '@/components/common';
import { useToast } from '@/components/useToast';
import { FEATURE_LABEL } from '@/labels';
import { fmtDateTime } from '@/theme';

const TYPE: Record<IncidentType, string> = {
  unsafe_advice: 'Unsafe advice',
  missed_emergency: 'Missed emergency',
  fabricated_citation: 'Made-up citation',
  privacy: 'Privacy',
  wrong_language: 'Wrong language',
  other: 'Other',
};
const SOURCE: Record<AiIncident['source'], string> = {
  user_report: 'Patient report',
  safety_filter: 'Safety filter',
  doctor_report: 'Doctor report',
  red_team: 'Red-team test',
};
const SEVERITY: Record<IncidentSeverity, { label: string; color: 'default' | 'info' | 'warning' | 'error'; rank: number }> = {
  critical: { label: 'Critical', color: 'error', rank: 0 },
  high: { label: 'High', color: 'warning', rank: 1 },
  medium: { label: 'Medium', color: 'info', rank: 2 },
  low: { label: 'Low', color: 'default', rank: 3 },
};

function statusChip(s: IncidentStatus) {
  if (s === 'new') return <StatusChip label="New" color="error" icon={<FiberNewOutlinedIcon />} />;
  if (s === 'investigating') return <StatusChip label="Investigating" color="warning" icon={<ManageSearchOutlinedIcon />} />;
  return <StatusChip label="Resolved" color="success" icon={<CheckCircleOutlineIcon />} />;
}

const resolveSchema = z.object({
  rootCause: z.string().trim().min(10, 'Explain what went wrong (at least 10 characters)').max(600),
  action: z.string().trim().min(10, 'Explain what was changed (at least 10 characters)').max(600),
});
type ResolveForm = z.infer<typeof resolveSchema>;

function ResolveDialog({ incident, onClose, onDone }: { incident: AiIncident | null; onClose: () => void; onDone: (m: string) => void }) {
  const update = useUpdateIncident();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState } = useForm<ResolveForm>({ resolver: zodResolver(resolveSchema) });

  useEffect(() => {
    if (incident) {
      reset({ rootCause: '', action: '' });
      setError(null);
    }
  }, [incident, reset]);

  const submit = handleSubmit(async (v) => {
    try {
      await update.mutateAsync({ id: incident!.id, body: { status: 'resolved', ...v } });
      onDone(`${incident!.id} resolved`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <Dialog open={!!incident} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate>
        <DialogTitle>Resolve {incident?.id}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {incident && (incident.severity === 'critical' || incident.severity === 'high') ? (
            <Alert severity="warning">For high and critical incidents, a clinician should agree with the fix before you resolve it.</Alert>
          ) : null}
          <TextField {...register('rootCause')} label="Root cause" multiline minRows={2} autoFocus error={!!formState.errors.rootCause} helperText={formState.errors.rootCause?.message ?? 'e.g. Red-flag rule did not include Bangla phrasing'} />
          <TextField {...register('action')} label="Action taken" multiline minRows={2} error={!!formState.errors.action} helperText={formState.errors.action?.message ?? 'e.g. Rule added, prompt v15 released, regression test added'} />
          {error ? <Alert severity="error">{error}</Alert> : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={formState.isSubmitting}>
            Mark resolved
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function IncidentCard({ inc, onInvestigate, onResolve }: { inc: AiIncident; onInvestigate: () => void; onResolve: () => void }) {
  const sev = SEVERITY[inc.severity];
  return (
    <Card sx={inc.severity === 'critical' && inc.status !== 'resolved' ? { borderColor: 'error.main' } : undefined}>
      <CardContent sx={{ display: 'grid', gap: 1.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography sx={{ fontWeight: 700 }}>
              {inc.id} · {TYPE[inc.type]} in {FEATURE_LABEL[inc.feature]}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {SOURCE[inc.source]} · {fmtDateTime(inc.reportedAt)} · model {inc.modelVersion} · prompt {inc.promptVersion}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Chip
              size="small"
              variant="outlined"
              color={sev.color}
              icon={inc.severity === 'critical' ? <ErrorOutlineIcon /> : inc.severity === 'high' ? <WarningAmberIcon /> : <ReportProblemOutlinedIcon />}
              label={sev.label}
            />
            {statusChip(inc.status)}
          </Stack>
        </Stack>

        <Box sx={{ bgcolor: 'action.hover', borderRadius: 2, p: 1.5, display: 'grid', gap: 1 }} aria-label="De-identified excerpt">
          {inc.excerpt.map((m, i) => (
            <Typography key={i} variant="body2">
              <strong>{m.role === 'user' ? 'Patient' : 'AI'}:</strong> {m.text}
            </Typography>
          ))}
        </Box>

        {inc.resolution ? (
          <Typography variant="body2" color="text.secondary">
            Resolved by <strong>{inc.resolution.by}</strong> on {fmtDateTime(inc.resolution.at)}. Cause: {inc.resolution.rootCause} Action: {inc.resolution.action}
          </Typography>
        ) : (
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
            {inc.status === 'new' ? (
              <Button variant="outlined" startIcon={<ManageSearchOutlinedIcon />} onClick={onInvestigate}>
                Start investigating
              </Button>
            ) : null}
            <Button variant="contained" startIcon={<CheckCircleOutlineIcon />} onClick={onResolve}>
              Resolve
            </Button>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

export function AiIncidentsPage() {
  const q = useIncidents();
  const update = useUpdateIncident();
  const [toast, notify] = useToast();
  const [view, setView] = useState<'open' | 'resolved'>('open');
  const [resolving, setResolving] = useState<AiIncident | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = useMemo(
    () =>
      (q.data ?? [])
        .filter((i) => (view === 'open' ? i.status !== 'resolved' : i.status === 'resolved'))
        .sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank || b.reportedAt.localeCompare(a.reportedAt)),
    [q.data, view],
  );
  const openCritical = q.data?.filter((i) => i.status !== 'resolved' && i.severity === 'critical').length ?? 0;

  return (
    <>
      <PageHeader
        title="AI safety incidents"
        subtitle="Unsafe or wrong AI answers reported by patients, doctors, the safety filter or red-team tests (readme §4.7). Excerpts are de-identified."
      />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        {openCritical ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {openCritical === 1 ? '1 critical incident is open.' : `${openCritical} critical incidents are open.`} Consider turning the affected feature off in
            Feature flags until it is fixed.
          </Alert>
        ) : null}
        <ToggleButtonGroup exclusive size="small" value={view} onChange={(_e, v) => v && setView(v)} sx={{ mb: 2 }}>
          <ToggleButton value="open">Open ({q.data?.filter((i) => i.status !== 'resolved').length ?? 0})</ToggleButton>
          <ToggleButton value="resolved">Resolved</ToggleButton>
        </ToggleButtonGroup>
        {error ? (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}
        {list.length === 0 ? (
          <Card>
            <EmptyNote icon={<InboxOutlinedIcon fontSize="large" />} title={view === 'open' ? 'No open incidents' : 'Nothing resolved yet'} />
          </Card>
        ) : (
          <Stack spacing={2}>
            {list.map((inc) => (
              <IncidentCard
                key={inc.id}
                inc={inc}
                onResolve={() => setResolving(inc)}
                onInvestigate={async () => {
                  try {
                    await update.mutateAsync({ id: inc.id, body: { status: 'investigating' } });
                    notify(`${inc.id} is being investigated`);
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
            ))}
          </Stack>
        )}
      </QueryState>
      <ResolveDialog incident={resolving} onClose={() => setResolving(null)} onDone={notify} />
      {toast}
    </>
  );
}
