import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Snackbar,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';

import { USE_MOCK_API } from '@/api/client';
import { api } from '@/api/endpoints';
import { useCheckCredential, useUploadPaper, useVerifications, useVerifyDoctor } from '@/api/queries';
import type { CheckField, CheckResult, DocumentKind, DoctorVerification, VerificationStatus } from '@/api/types';
import { AddDoctorDialog } from '@/components/AddDoctorDialog';
import { EmptyNote, PageHeader, QueryState, StatusChip } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { DOC_LABEL, missingPapers, requiredPapers } from '@/labels';
import { fmtDateTime, fmtPhone } from '@/theme';

const FIELD_LABEL: Record<CheckField, string> = {
  name: 'Name',
  bmdc_number: 'BMDC number',
  photo: 'Photo',
  expiry: 'Registration validity',
  registry: 'BMDC registry',
};

function checkChip(r: CheckResult) {
  if (r === 'match') return <StatusChip label="Matches" color="success" icon={<CheckCircleOutlineIcon />} />;
  if (r === 'mismatch') return <StatusChip label="Mismatch" color="error" icon={<ErrorOutlineIcon />} />;
  return <StatusChip label="Check manually" color="default" icon={<HelpOutlineIcon />} />;
}

function statusChip(s: VerificationStatus) {
  if (s === 'approved') return <StatusChip label="Approved" color="success" icon={<CheckCircleOutlineIcon />} />;
  if (s === 'rejected') return <StatusChip label="Rejected" color="error" icon={<BlockIcon />} />;
  return <StatusChip label="Pending" color="warning" icon={<HourglassEmptyIcon />} />;
}

const flagCount = (v: DoctorVerification) => (v.ai ? v.ai.checks.filter((c) => c.result === 'mismatch').length : 0);

/** the papers the application must carry; missing ones can be uploaded here (e.g. for a doctor added in person) */
function Papers({ v }: { v: DoctorVerification }) {
  const upload = useUploadPaper();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<DocumentKind | null>(null);
  const required = requiredPapers(v);
  const extra = v.documents.filter((d) => !required.includes(d.kind));
  const missing = missingPapers(v);
  const pick = (kind: DocumentKind, file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(kind);
    upload.mutate(
      { v, kind, file },
      { onError: (e) => setError(e instanceof Error ? e.message : 'Upload failed'), onSettled: () => setBusy(null) },
    );
  };

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        Papers ({required.length - missing.length} of {required.length} required)
      </Typography>
      {missing.length && v.status === 'pending' ? (
        <Alert severity="warning" sx={{ mb: 1.5 }}>
          Approve stays off until every required paper is uploaded. Missing: {missing.map((k) => DOC_LABEL[k]).join(', ')}.
        </Alert>
      ) : null}
      <Table size="small" aria-label="Papers">
        <TableBody>
          {required.map((kind) => {
            const d = v.documents.find((x) => x.kind === kind);
            return (
              <TableRow key={kind}>
                <TableCell sx={{ fontWeight: 600, width: '40%' }}>{DOC_LABEL[kind]}</TableCell>
                <TableCell>
                  {d ? (
                    <PaperChip v={v} kind={kind} name={d.name} url={d.url} onError={setError} />
                  ) : (
                    <StatusChip label="Missing" color="error" icon={<ErrorOutlineIcon />} />
                  )}
                </TableCell>
                <TableCell align="right">
                  {v.status === 'pending' ? (
                    <Button size="small" component="label" startIcon={<UploadFileOutlinedIcon />} disabled={busy !== null}>
                      {busy === kind ? 'Uploading…' : d ? 'Replace' : 'Upload'}
                      <input hidden type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => pick(kind, e.target.files?.[0])} />
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
          {extra.map((d) => (
            <TableRow key={d.id}>
              <TableCell sx={{ width: '40%' }}>{DOC_LABEL[d.kind]} (extra)</TableCell>
              <TableCell colSpan={2}>
                <PaperChip v={v} kind={d.kind} name={d.name} url={d.url} onError={setError} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {error ? (
        <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {USE_MOCK_API && v.documents.every((d) => !d.url) ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          Files open from secure, short-lived links once the API is connected. In the demo, papers you upload here open in this browser.
        </Typography>
      ) : null}
    </Box>
  );
}

/** an uploaded paper; with the API it opens from a short-lived link fetched on click */
function PaperChip({ v, kind, name, url, onError }: { v: DoctorVerification; kind: DocumentKind; name: string; url: string | null; onError: (m: string) => void }) {
  const [opening, setOpening] = useState(false);
  if (url) {
    return <Chip icon={<DescriptionOutlinedIcon />} label={name} component="a" href={url} target="_blank" rel="noopener noreferrer" clickable size="small" />;
  }
  if (USE_MOCK_API) return <Chip icon={<DescriptionOutlinedIcon />} label={name} variant="outlined" size="small" />;
  const open = async () => {
    // open the tab now, so the browser does not block it as a pop-up
    const tab = window.open('', '_blank');
    setOpening(true);
    try {
      const link = await api.paperUrl(v.doctorId, kind);
      if (tab && link) tab.location.href = link;
      else if (link) window.open(link, '_blank', 'noopener');
    } catch (e) {
      tab?.close();
      onError(e instanceof Error ? e.message : 'The paper could not be opened');
    } finally {
      setOpening(false);
    }
  };
  return <Chip icon={<DescriptionOutlinedIcon />} label={opening ? 'Opening…' : name} onClick={() => void open()} clickable size="small" />;
}

/** AI reads the BMDC certificate and compares it with the application */
function ReadWithAi({ v }: { v: DoctorVerification }) {
  const check = useCheckCredential();
  if (USE_MOCK_API || v.status !== 'pending' || !v.documents.some((d) => d.kind === 'bmdc_certificate')) return null;
  return (
    <Stack sx={{ alignItems: 'flex-end' }}>
      <Button color="inherit" size="small" loading={check.isPending} onClick={() => check.mutate(v.doctorId)}>
        Read with AI
      </Button>
      {check.error ? (
        <Typography variant="caption" color="error">
          {check.error.message}
        </Typography>
      ) : null}
    </Stack>
  );
}

function Detail({ v, onDecide }: { v: DoctorVerification; onDecide: (d: 'approved' | 'rejected') => void }) {
  const ai = v.ai;
  const mismatches = flagCount(v);
  const check = (f: string) => ai?.checks.find((c) => c.field === f);
  const compare = [
    { field: 'name', label: 'Name', submitted: v.submitted.name, read: ai?.extracted.name },
    { field: 'bmdc_number', label: 'BMDC number', submitted: v.submitted.bmdcNumber, read: ai?.extracted.bmdcNumber },
    { field: 'qualification', label: 'Qualification', submitted: v.submitted.qualification, read: ai?.extracted.qualification },
  ];
  const otherChecks = ai?.checks.filter((c) => !['name', 'bmdc_number'].includes(c.field)) ?? [];
  const missing = missingPapers(v);

  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 2.5 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" component="h2">
              {v.doctorName}
            </Typography>
            <Typography color="text.secondary">
              {v.specialty}
              {v.isSpecialist && v.specialistDegree ? ` · ${v.specialistDegree}` : ' · MBBS (not a specialist)'} · {fmtPhone(v.phone)} ·{' '}
              {v.source === 'admin' ? `added by ${v.addedBy ?? 'an admin'}` : 'applied'} {fmtDateTime(v.submittedAt)}
            </Typography>
            {v.source === 'admin' ? (
              <Chip size="small" icon={<PersonAddAltOutlinedIcon />} label="Added in person" variant="outlined" sx={{ mt: 1 }} />
            ) : null}
          </Box>
          {statusChip(v.status)}
        </Stack>

        <Alert severity="info" icon={<AutoAwesomeOutlinedIcon />} variant="outlined">
          AI only reads the documents and flags differences. You make the final decision.
        </Alert>

        {!ai ? (
          <Alert severity="warning" icon={<WarningAmberIcon />} action={<ReadWithAi v={v} />}>
            {USE_MOCK_API
              ? 'The documents could not be read automatically. Check every document yourself.'
              : 'The BMDC certificate has not been read yet. Read it with AI, or check every document yourself.'}
          </Alert>
        ) : mismatches ? (
          <Alert severity="error" icon={<ErrorOutlineIcon />}>
            {mismatches === 1 ? '1 item does not match.' : `${mismatches} items do not match.`} Look at them closely before deciding.
          </Alert>
        ) : null}

        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" aria-label="Application compared with the documents">
            <TableHead>
              <TableRow>
                <TableCell>Field</TableCell>
                <TableCell>In the application</TableCell>
                <TableCell>Read from the document</TableCell>
                <TableCell>Check</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {compare.map((row) => {
                const c = check(row.field);
                return (
                  <TableRow key={row.field}>
                    <TableCell sx={{ fontWeight: 600 }}>{row.label}</TableCell>
                    <TableCell>{row.submitted}</TableCell>
                    <TableCell>{row.read ?? <Typography color="text.secondary">Not read</Typography>}</TableCell>
                    <TableCell>
                      {c ? (
                        <Stack spacing={0.5}>
                          {checkChip(c.result)}
                          <Typography variant="caption" color="text.secondary">
                            {c.note}
                          </Typography>
                        </Stack>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          No automatic check
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>

        {otherChecks.length ? (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Other checks
            </Typography>
            <Stack spacing={1.5}>
              {otherChecks.map((c) => (
                <Stack key={c.field} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
                  <Box sx={{ minWidth: 170 }}>{checkChip(c.result)}</Box>
                  <Typography variant="body2">
                    <strong>{FIELD_LABEL[c.field]}:</strong> {c.note}
                  </Typography>
                </Stack>
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Read by {ai?.modelVersion}
            </Typography>
          </Box>
        ) : null}

        <Papers v={v} />

        <Divider />

        {v.status === 'pending' ? (
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
            <Button color="error" variant="outlined" startIcon={<BlockIcon />} onClick={() => onDecide('rejected')}>
              Reject
            </Button>
            <Button
              variant="contained"
              startIcon={<CheckCircleOutlineIcon />}
              disabled={missing.length > 0}
              title={missing.length ? 'Upload the missing papers first' : undefined}
              onClick={() => onDecide('approved')}>
              Approve
            </Button>
          </Stack>
        ) : v.review ? (
          <Typography variant="body2" color="text.secondary">
            {v.status === 'approved' ? 'Approved' : 'Rejected'} by <strong>{v.review.reviewer}</strong> on {fmtDateTime(v.review.at)}: “{v.review.reason}”
          </Typography>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function DoctorsPage() {
  const q = useVerifications();
  const verify = useVerifyDoctor();
  const [tab, setTab] = useState<VerificationStatus>('pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<'approved' | 'rejected' | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const list = useMemo(
    () =>
      (q.data ?? [])
        .filter((v) => v.status === tab)
        // pending: oldest first so nobody waits too long; decided: newest first
        .sort((a, b) => (tab === 'pending' ? a.submittedAt.localeCompare(b.submittedAt) : b.submittedAt.localeCompare(a.submittedAt))),
    [q.data, tab],
  );
  const selected = list.find((v) => v.id === selectedId) ?? list[0] ?? null;
  const count = (s: VerificationStatus) => q.data?.filter((v) => v.status === s).length ?? 0;
  const mismatches = selected ? flagCount(selected) : 0;

  return (
    <>
      <PageHeader
        title="Doctor verification"
        subtitle="Check each doctor's BMDC registration, national ID and degrees before they can see patients."
        action={
          <Button variant="contained" startIcon={<PersonAddAltOutlinedIcon />} onClick={() => setAdding(true)}>
            Add doctor
          </Button>
        }
      />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Tabs value={tab} onChange={(_e, v: VerificationStatus) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="pending" label={`Pending (${count('pending')})`} />
          <Tab value="approved" label={`Approved (${count('approved')})`} />
          <Tab value="rejected" label={`Rejected (${count('rejected')})`} />
        </Tabs>

        {list.length === 0 ? (
          <Card>
            <EmptyNote icon={<InboxOutlinedIcon fontSize="large" />} title={tab === 'pending' ? 'No applications waiting' : 'Nothing here yet'} />
          </Card>
        ) : (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '320px 1fr' }, alignItems: 'start' }}>
            <Card>
              <List disablePadding aria-label="Applications">
                {list.map((v, i) => {
                  const n = flagCount(v);
                  return (
                    <Box key={v.id}>
                      {i ? <Divider /> : null}
                      <ListItemButton selected={selected?.id === v.id} onClick={() => setSelectedId(v.id)}>
                        <ListItemIcon sx={{ minWidth: 36 }}>
                          {!v.ai ? (
                            <WarningAmberIcon color="warning" titleAccess="Could not be read" />
                          ) : n ? (
                            <ErrorOutlineIcon color="error" titleAccess={`${n} mismatches`} />
                          ) : (
                            <CheckCircleOutlineIcon color="success" titleAccess="No mismatches" />
                          )}
                        </ListItemIcon>
                        <ListItemText
                          primary={v.doctorName}
                          secondary={`${v.specialty} · ${missingPapers(v).length && v.status === 'pending' ? `${missingPapers(v).length} paper${missingPapers(v).length > 1 ? 's' : ''} missing` : !v.ai ? 'not read' : n ? `${n} mismatch${n > 1 ? 'es' : ''}` : 'no mismatches'} · ${fmtDateTime(v.submittedAt)}`}
                        />
                      </ListItemButton>
                    </Box>
                  );
                })}
              </List>
            </Card>
            {selected ? <Detail v={selected} onDecide={setDecision} /> : null}
          </Box>
        )}
      </QueryState>

      <ReasonDialog
        open={!!decision && !!selected}
        title={decision === 'approved' ? `Approve ${selected?.doctorName}?` : `Reject ${selected?.doctorName}?`}
        description={
          decision === 'approved'
            ? 'They will get a verified badge and can start taking appointments.'
            : 'They will be told the application was not approved and can apply again with correct documents.'
        }
        actionLabel={decision === 'approved' ? 'Approve' : 'Reject'}
        danger={decision === 'rejected'}
        confirm={
          decision === 'approved' && selected && (!selected.ai || mismatches > 0)
            ? 'I checked the flagged items and the documents myself'
            : undefined
        }
        onClose={() => setDecision(null)}
        onSubmit={async (reason) => {
          const v = await verify.mutateAsync({ id: selected!.id, decision: decision!, reason });
          setSnack(`${v.doctorName} ${v.status}`);
          setSelectedId(null);
        }}
      />
      <AddDoctorDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(v) => {
          setTab('pending');
          setSelectedId(v.id);
        }}
      />
      <Snackbar open={!!snack} autoHideDuration={3000} onClose={() => setSnack(null)}>
        <Alert severity="success" variant="filled" onClose={() => setSnack(null)}>
          {snack}
        </Alert>
      </Snackbar>
    </>
  );
}
