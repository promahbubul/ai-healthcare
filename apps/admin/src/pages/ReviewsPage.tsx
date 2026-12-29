import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { Alert, Box, Button, Card, CardContent, Chip, Rating, Snackbar, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import { useMemo, useState } from 'react';

import { useModerateReview, useReviews } from '@/api/queries';
import type { ModeratedReview, ReviewFlagKind, ReviewStatus } from '@/api/types';
import { EmptyNote, PageHeader, QueryState, StatusChip } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { fmtDateTime } from '@/theme';

const FLAG_LABEL: Record<ReviewFlagKind, string> = {
  abusive: 'Abusive language',
  personal_data: 'Personal data',
  burst: 'Review burst',
  same_device: 'Same device',
  new_account: 'New account',
  duplicate_text: 'Duplicate text',
  doctor_report: 'Reported by doctor',
  contact_or_link: 'Phone number or link',
  spam: 'Spam',
  likely_fake: 'Looks fake',
  off_topic: 'Off topic',
  sensitive_health: 'Private health details',
  rating_mismatch: 'Stars and text disagree',
  ai_not_checked: 'Not checked by AI',
};
const SOURCE_LABEL = { ai: 'AI', rule: 'Rule', doctor: 'Doctor' } as const;

function statusChip(s: ReviewStatus) {
  if (s === 'published') return <StatusChip label="Published" color="success" icon={<VisibilityOutlinedIcon />} />;
  if (s === 'hidden') return <StatusChip label="Hidden" color="default" icon={<VisibilityOffOutlinedIcon />} />;
  return <StatusChip label="Flagged" color="warning" icon={<FlagOutlinedIcon />} />;
}

function ReviewCard({ r, onAct }: { r: ModeratedReview; onAct: (status: 'published' | 'hidden') => void }) {
  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 1.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography sx={{ fontWeight: 600 }}>
              {r.patientLabel} → {r.doctorName}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Rating value={r.rating} readOnly size="small" aria-label={`${r.rating} out of 5 stars`} />
              <Typography variant="body2" color="text.secondary">
                {fmtDateTime(r.createdAt)}
              </Typography>
              {r.verifiedAppointment ? (
                <Tooltip title="Left after a completed appointment with this doctor">
                  <Chip size="small" icon={<VerifiedOutlinedIcon />} label="Verified visit" color="primary" variant="outlined" />
                </Tooltip>
              ) : (
                <Chip size="small" label="No completed visit" color="error" variant="outlined" />
              )}
            </Stack>
          </Box>
          {statusChip(r.status)}
        </Stack>

        <Typography sx={{ whiteSpace: 'pre-wrap', bgcolor: 'action.hover', p: 1.5, borderRadius: 2 }}>{r.text}</Typography>

        {r.flags.length ? (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {r.flags.map((f, i) => (
              <Tooltip key={i} title={f.detail}>
                <Chip size="small" icon={<FlagOutlinedIcon />} label={`${FLAG_LABEL[f.kind]} · ${SOURCE_LABEL[f.source]}`} variant="outlined" color="warning" />
              </Tooltip>
            ))}
          </Stack>
        ) : null}
        {r.flags.length ? (
          <Stack component="ul" sx={{ m: 0, pl: 2.5 }} spacing={0.25}>
            {r.flags.map((f, i) => (
              <Typography key={i} component="li" variant="body2" color="text.secondary">
                {f.detail}
              </Typography>
            ))}
          </Stack>
        ) : null}

        {r.moderation ? (
          <Typography variant="body2" color="text.secondary">
            {r.status === 'hidden' ? 'Hidden' : 'Published'} by <strong>{r.moderation.moderator}</strong> on {fmtDateTime(r.moderation.at)}: “{r.moderation.reason}”
          </Typography>
        ) : null}

        <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
          {r.status !== 'hidden' ? (
            <Button color="error" variant="outlined" startIcon={<BlockIcon />} onClick={() => onAct('hidden')}>
              Hide
            </Button>
          ) : null}
          {r.status !== 'published' ? (
            <Button variant="contained" startIcon={<CheckCircleOutlineIcon />} onClick={() => onAct('published')}>
              Publish
            </Button>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}

export function ReviewsPage() {
  const q = useReviews();
  const moderate = useModerateReview();
  const [tab, setTab] = useState<ReviewStatus>('flagged');
  const [action, setAction] = useState<{ review: ModeratedReview; status: 'published' | 'hidden' } | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  const list = useMemo(() => (q.data ?? []).filter((r) => r.status === tab).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [q.data, tab]);
  const count = (s: ReviewStatus) => q.data?.filter((r) => r.status === s).length ?? 0;

  return (
    <>
      <PageHeader
        title="Review moderation"
        subtitle="Flagged reviews stay hidden until a person decides. Doctors can report a review but cannot remove it."
      />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Tabs value={tab} onChange={(_e, v: ReviewStatus) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="flagged" label={`Flagged (${count('flagged')})`} />
          <Tab value="published" label={`Published (${count('published')})`} />
          <Tab value="hidden" label={`Hidden (${count('hidden')})`} />
        </Tabs>
        {list.length === 0 ? (
          <Card>
            <EmptyNote icon={<InboxOutlinedIcon fontSize="large" />} title={tab === 'flagged' ? 'No reviews waiting' : 'Nothing here yet'} />
          </Card>
        ) : (
          <Stack spacing={2}>
            {list.map((r) => (
              <ReviewCard key={r.id} r={r} onAct={(status) => setAction({ review: r, status })} />
            ))}
          </Stack>
        )}
      </QueryState>

      <ReasonDialog
        open={!!action}
        title={action?.status === 'hidden' ? 'Hide this review?' : 'Publish this review?'}
        description={
          action?.status === 'hidden'
            ? 'It will not show on the doctor’s profile. The patient is not told who hid it.'
            : 'It will show on the doctor’s profile and count towards the rating.'
        }
        actionLabel={action?.status === 'hidden' ? 'Hide' : 'Publish'}
        danger={action?.status === 'hidden'}
        onClose={() => setAction(null)}
        onSubmit={async (reason) => {
          const r = await moderate.mutateAsync({ id: action!.review.id, status: action!.status, reason });
          setSnack(`Review ${r.status}`);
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
