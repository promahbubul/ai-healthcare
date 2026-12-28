import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import MarkEmailUnreadOutlinedIcon from '@mui/icons-material/MarkEmailUnreadOutlined';
import PendingOutlinedIcon from '@mui/icons-material/PendingOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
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
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';

import { useTickets, useUpdateTicket } from '@/api/queries';
import type { SupportTicket, TicketCategory, TicketPriority, TicketStatus } from '@/api/types';
import { useAuth } from '@/auth';
import { EmptyNote, PageHeader, QueryState, StatusChip } from '@/components/common';
import { useToast } from '@/components/useToast';
import { fmtDateTime } from '@/theme';

const CATEGORY: Record<TicketCategory, string> = {
  appointment_dispute: 'Appointment dispute',
  payment: 'Payment',
  account: 'Account',
  technical: 'Technical',
  other: 'Other',
};
const PRIORITY: Record<TicketPriority, { label: string; color: 'default' | 'primary' | 'warning' | 'error' }> = {
  low: { label: 'Low', color: 'default' },
  normal: { label: 'Normal', color: 'primary' },
  high: { label: 'High', color: 'warning' },
  urgent: { label: 'Urgent', color: 'error' },
};
const PRIORITY_RANK: Record<TicketPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

function statusChip(s: TicketStatus) {
  if (s === 'open') return <StatusChip label="Open" color="warning" icon={<MarkEmailUnreadOutlinedIcon />} />;
  if (s === 'in_progress') return <StatusChip label="In progress" color="primary" icon={<PendingOutlinedIcon />} />;
  return <StatusChip label="Resolved" color="success" icon={<CheckCircleOutlineIcon />} />;
}

function TicketDetail({ t, notify }: { t: SupportTicket; notify: (m: string) => void }) {
  const { session } = useAuth();
  const update = useUpdateTicket();
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const me = session?.name ?? 'Admin';

  const run = async (body: Parameters<typeof update.mutateAsync>[0], msg: string) => {
    setError(null);
    try {
      await update.mutateAsync(body);
      notify(msg);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" component="h2">
              {t.subject}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              #{t.id} · {CATEGORY[t.category]} · from {t.requester} · {fmtDateTime(t.createdAt)}
              {t.appointmentId ? ` · appointment ${t.appointmentId}` : ''}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Chip size="small" label={PRIORITY[t.priority].label} color={PRIORITY[t.priority].color} variant="outlined" />
            {statusChip(t.status)}
          </Stack>
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            Assigned to: <strong>{t.assignee ?? 'nobody'}</strong>
          </Typography>
          {t.assignee !== me ? (
            <Button size="small" startIcon={<AssignmentIndOutlinedIcon />} onClick={() => run({ id: t.id, assignee: me }, 'Assigned to you')}>
              Assign to me
            </Button>
          ) : null}
          <TextField
            select
            size="small"
            label="Status"
            value={t.status}
            onChange={(e) => run({ id: t.id, status: e.target.value as TicketStatus }, 'Status updated')}
            sx={{ minWidth: 160 }}>
            <MenuItem value="open">Open</MenuItem>
            <MenuItem value="in_progress">In progress</MenuItem>
            <MenuItem value="resolved">Resolved</MenuItem>
          </TextField>
        </Stack>

        <Divider />

        <Stack spacing={1.5} aria-label="Conversation">
          {t.messages.map((m) => (
            <Box
              key={m.id}
              sx={{
                alignSelf: m.from === 'staff' ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                bgcolor: m.from === 'staff' ? 'primary.main' : 'action.hover',
                color: m.from === 'staff' ? 'primary.contrastText' : 'text.primary',
                px: 2,
                py: 1.25,
                borderRadius: 2,
              }}>
              <Typography variant="caption" sx={{ opacity: 0.85, display: 'block' }}>
                {m.author} · {fmtDateTime(m.at)}
              </Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap' }}>{m.text}</Typography>
            </Box>
          ))}
        </Stack>

        {error ? <Alert severity="error">{error}</Alert> : null}

        {t.status !== 'resolved' ? (
          <Stack
            component="form"
            spacing={1}
            onSubmit={async (e) => {
              e.preventDefault();
              if (reply.trim().length < 2) return;
              if (await run({ id: t.id, reply }, 'Reply sent')) setReply('');
            }}>
            <TextField
              label={`Reply to ${t.requester}`}
              multiline
              minRows={2}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              helperText="The requester sees this in the app. Don't ask for passwords or OTP codes."
            />
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button
                variant="outlined"
                disabled={reply.trim().length < 2 || update.isPending}
                onClick={async () => {
                  if (await run({ id: t.id, reply, status: 'resolved' }, 'Replied and resolved')) setReply('');
                }}>
                Reply & resolve
              </Button>
              <Button type="submit" variant="contained" startIcon={<SendOutlinedIcon />} disabled={reply.trim().length < 2} loading={update.isPending}>
                Send reply
              </Button>
            </Stack>
          </Stack>
        ) : (
          <Button sx={{ justifySelf: 'start' }} onClick={() => run({ id: t.id, status: 'open' }, 'Ticket reopened')}>
            Reopen ticket
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function SupportPage() {
  const q = useTickets();
  const [toast, notify] = useToast();
  const [view, setView] = useState<'active' | 'resolved'>('active');
  const [category, setCategory] = useState<TicketCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const list = useMemo(
    () =>
      (q.data ?? [])
        .filter((t) => (view === 'active' ? t.status !== 'resolved' : t.status === 'resolved') && (category === 'all' || t.category === category))
        // most urgent first, then oldest first so nobody waits too long
        .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.createdAt.localeCompare(b.createdAt)),
    [q.data, view, category],
  );
  const selected = list.find((t) => t.id === selectedId) ?? list[0] ?? null;

  return (
    <>
      <PageHeader title="Support tickets" subtitle="Questions, problems and appointment disputes from patients and doctors." />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <ToggleButtonGroup exclusive size="small" value={view} onChange={(_e, v) => v && setView(v)}>
            <ToggleButton value="active">Open & in progress ({q.data?.filter((t) => t.status !== 'resolved').length ?? 0})</ToggleButton>
            <ToggleButton value="resolved">Resolved</ToggleButton>
          </ToggleButtonGroup>
          <TextField select size="small" label="Category" value={category} onChange={(e) => setCategory(e.target.value as TicketCategory | 'all')} sx={{ minWidth: 200 }}>
            <MenuItem value="all">All categories</MenuItem>
            {(Object.keys(CATEGORY) as TicketCategory[]).map((c) => (
              <MenuItem key={c} value={c}>
                {CATEGORY[c]}
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        {list.length === 0 ? (
          <Card>
            <EmptyNote icon={<InboxOutlinedIcon fontSize="large" />} title="No tickets here" />
          </Card>
        ) : (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '340px 1fr' }, alignItems: 'start' }}>
            <Card>
              <List disablePadding aria-label="Tickets">
                {list.map((t, i) => (
                  <Box key={t.id}>
                    {i ? <Divider /> : null}
                    <ListItemButton selected={selected?.id === t.id} onClick={() => setSelectedId(t.id)} sx={{ alignItems: 'flex-start' }}>
                      <ListItemText
                        primary={t.subject}
                        secondary={`${PRIORITY[t.priority].label} · ${CATEGORY[t.category]} · ${t.assignee ?? 'unassigned'} · ${fmtDateTime(t.updatedAt)}`}
                        slotProps={{ primary: { sx: { fontWeight: t.status === 'open' ? 700 : 500 } } }}
                      />
                    </ListItemButton>
                  </Box>
                ))}
              </List>
            </Card>
            {selected ? <TicketDetail key={selected.id} t={selected} notify={notify} /> : null}
          </Box>
        )}
      </QueryState>
      {toast}
    </>
  );
}
