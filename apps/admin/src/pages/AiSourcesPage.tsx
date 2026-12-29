import { zodResolver } from '@hookform/resolvers/zod';
import AddIcon from '@mui/icons-material/Add';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import EditNoteOutlinedIcon from '@mui/icons-material/EditNoteOutlined';
import {
  Alert,
  Autocomplete,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { USE_MOCK_API } from '@/api/client';
import { useAddSource, useReviewSource, useSources } from '@/api/queries';
import type { AiFeature, AiSource, SourceStatus } from '@/api/types';
import { PageHeader, QueryState, StatusChip } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { useToast } from '@/components/useToast';
import { FEATURE_LABEL } from '@/labels';
import { fmtDate, fmtNumber } from '@/theme';

const FEATURES = Object.keys(FEATURE_LABEL) as AiFeature[];

function statusChip(s: SourceStatus) {
  if (s === 'approved') return <StatusChip label="Approved" color="success" icon={<CheckCircleOutlineIcon />} />;
  if (s === 'draft') return <StatusChip label="Draft, not in use" color="warning" icon={<EditNoteOutlinedIcon />} />;
  return <StatusChip label="Retired" color="default" icon={<ArchiveOutlinedIcon />} />;
}

const addSchema = z.object({
  title: z.string().trim().min(5, 'Enter a clear title').max(160),
  publisher: z.string().trim().min(2, 'Who published it?').max(120),
  sourceUrl: z.union([z.literal(''), z.url('Enter a full link starting with https://')]),
  license: z.string().trim().min(3, 'How are we allowed to use it? e.g. Public, attribution').max(160),
  usedBy: z.array(z.enum(FEATURES as [AiFeature, ...AiFeature[]])).min(1, 'Pick at least one AI feature'),
  /** with the API the text itself is stored and indexed; the demo keeps only the details */
  content: USE_MOCK_API
    ? z.string().optional()
    : z.string().trim().min(50, 'Paste the reviewed text (at least 50 characters)').max(200_000, 'Too long: split it into several sources'),
});
type AddForm = z.infer<typeof addSchema>;

function AddSourceDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (m: string) => void }) {
  const add = useAddSource();
  const [error, setError] = useState<string | null>(null);
  const { register, control, handleSubmit, reset, formState } = useForm<AddForm>({ resolver: zodResolver(addSchema) });

  useEffect(() => {
    if (open) {
      reset({ title: '', publisher: '', sourceUrl: '', license: '', usedBy: USE_MOCK_API ? [] : ['assistant'], content: '' });
      setError(null);
    }
  }, [open, reset]);

  const submit = handleSubmit(async (v) => {
    try {
      const s = await add.mutateAsync(v);
      onSaved(`"${s.title}" added as a draft`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate>
        <DialogTitle>Add knowledge source</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <Alert severity="info" variant="outlined">
            New sources start as drafts. AI uses a source only after a clinician approves it. Add only licensed or otherwise permitted documents.
          </Alert>
          <TextField {...register('title')} label="Title" autoFocus error={!!formState.errors.title} helperText={formState.errors.title?.message} />
          <TextField {...register('publisher')} label="Publisher" error={!!formState.errors.publisher} helperText={formState.errors.publisher?.message} />
          <TextField {...register('sourceUrl')} label="Link (optional)" error={!!formState.errors.sourceUrl} helperText={formState.errors.sourceUrl?.message} />
          <TextField {...register('license')} label="Licence / permission" error={!!formState.errors.license} helperText={formState.errors.license?.message} />
          {USE_MOCK_API ? (
            <Controller
              control={control}
              name="usedBy"
              render={({ field, fieldState }) => (
                <Autocomplete
                  multiple
                  options={FEATURES}
                  value={field.value ?? []}
                  onChange={(_e, v) => field.onChange(v)}
                  getOptionLabel={(f) => FEATURE_LABEL[f]}
                  renderInput={(p) => <TextField {...p} label="Used by" error={!!fieldState.error} helperText={fieldState.error?.message} />}
                />
              )}
            />
          ) : (
            <TextField
              {...register('content')}
              label="Text"
              multiline
              minRows={6}
              maxRows={16}
              error={!!formState.errors.content}
              helperText={formState.errors.content?.message ?? 'The exact text the clinician reviews. Lines starting with "# " begin a new section.'}
            />
          )}
          {error ? <Alert severity="error">{error}</Alert> : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={formState.isSubmitting}>
            Add as draft
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function AiSourcesPage() {
  const q = useSources();
  const review = useReviewSource();
  const [toast, notify] = useToast();
  const [tab, setTab] = useState<SourceStatus>('approved');
  const [adding, setAdding] = useState(false);
  const [action, setAction] = useState<{ source: AiSource; status: 'approved' | 'retired' } | null>(null);
  const [reviewer, setReviewer] = useState('');

  const rows = useMemo(() => (q.data ?? []).filter((s) => s.status === tab), [q.data, tab]);
  const count = (s: SourceStatus) => q.data?.filter((x) => x.status === s).length ?? 0;

  const columns: GridColDef<AiSource>[] = [
    {
      field: 'title',
      headerName: 'Source',
      flex: 1.6,
      minWidth: 240,
      renderCell: ({ row }) => (
        <Stack sx={{ py: 1, justifyContent: 'center', height: '100%' }}>
          <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'normal' }}>
            {row.sourceUrl ? (
              <Link href={row.sourceUrl} target="_blank" rel="noopener noreferrer">
                {row.title}
              </Link>
            ) : (
              row.title
            )}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.publisher} · v{row.version} · {row.license}
          </Typography>
        </Stack>
      ),
    },
    {
      field: 'usedBy',
      headerName: 'Used by',
      flex: 1,
      minWidth: 200,
      sortable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, py: 1 }}>
          {row.usedBy.map((f) => (
            <Chip key={f} size="small" label={FEATURE_LABEL[f]} />
          ))}
        </Stack>
      ),
    },
    { field: 'chunks', headerName: 'Passages', width: 100, type: 'number', valueFormatter: (v: number) => fmtNumber(v) },
    {
      field: 'reviewedBy',
      headerName: 'Clinical review',
      flex: 1,
      minWidth: 180,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Typography variant="body2">{row.reviewedBy ?? '—'}</Typography>
          {row.reviewedAt ? (
            <Typography variant="caption" color="text.secondary">
              {fmtDate(row.reviewedAt)}
            </Typography>
          ) : null}
        </Stack>
      ),
    },
    { field: 'status', headerName: 'Status', width: 170, renderCell: ({ value }) => statusChip(value as SourceStatus) },
    {
      field: 'actions',
      headerName: '',
      width: 120,
      sortable: false,
      renderCell: ({ row }) =>
        row.status === 'draft' ? (
          <Button size="small" onClick={() => setAction({ source: row, status: 'approved' })}>
            Approve
          </Button>
        ) : row.status === 'approved' ? (
          <Button size="small" color="error" onClick={() => setAction({ source: row, status: 'retired' })}>
            Retire
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="AI knowledge sources"
        subtitle="The reviewed library AI answers from (readme §4.2). With no approved source, AI says it does not have reliable information."
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>
            Add source
          </Button>
        }
      />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="approved" label={`Approved (${count('approved')})`} />
          <Tab value="draft" label={`Drafts (${count('draft')})`} />
          <Tab value="retired" label={`Retired (${count('retired')})`} />
        </Tabs>
        <Card>
          <DataGrid
            rows={rows}
            columns={columns}
            autoHeight
            getRowHeight={() => 'auto'}
            disableRowSelectionOnClick
            hideFooter
            localeText={{ noRowsLabel: 'No sources here' }}
            sx={{ border: 0 }}
          />
        </Card>
      </QueryState>

      <AddSourceDialog open={adding} onClose={() => setAdding(false)} onSaved={notify} />
      <ReasonDialog
        open={!!action}
        title={action?.status === 'approved' ? `Approve "${action?.source.title}"?` : `Retire "${action?.source.title}"?`}
        description={
          action?.status === 'approved' ? (
            <>
              AI will start answering from this source. Approve only after a clinician has reviewed it.
              <TextField
                label="Clinician who reviewed it"
                value={reviewer}
                onChange={(e) => setReviewer(e.target.value)}
                fullWidth
                sx={{ mt: 2 }}
                required
              />
            </>
          ) : (
            'AI stops using it right away. Answers that relied on it will say there is not enough reliable information.'
          )
        }
        actionLabel={action?.status === 'approved' ? 'Approve' : 'Retire'}
        danger={action?.status === 'retired'}
        onClose={() => {
          setAction(null);
          setReviewer('');
        }}
        onSubmit={async (reason) => {
          const s = await review.mutateAsync({ id: action!.source.id, status: action!.status, reviewer, reason });
          notify(`"${s.title}" ${s.status}`);
          setReviewer('');
        }}
      />
      {toast}
    </>
  );
}
