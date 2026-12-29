import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmptyOutlined';
import ReplayIcon from '@mui/icons-material/Replay';
import UndoIcon from '@mui/icons-material/Undo';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { useMemo, useState } from 'react';

import { useCommission, usePayments, usePaymentSummary, useRetryRefund, useSetCommission } from '@/api/queries';
import type { AdminPayment, PaymentStatus, PaymentSummary } from '@/api/types';
import { PageHeader, QueryState, StatusChip } from '@/components/common';
import { useToast } from '@/components/useToast';
import { fmtDate, fmtDateTime, fmtNumber } from '@/theme';

const STATUS: Record<PaymentStatus, { label: string; color: 'success' | 'default' | 'warning' | 'error' | 'info'; icon: React.ReactElement }> = {
  SUCCEEDED: { label: 'Paid', color: 'success', icon: <CheckCircleOutlineIcon /> },
  PENDING: { label: 'Waiting', color: 'default', icon: <HourglassEmptyIcon /> },
  REFUND_PENDING: { label: 'Refund pending', color: 'warning', icon: <HourglassEmptyIcon /> },
  REFUNDED: { label: 'Refunded', color: 'info', icon: <UndoIcon /> },
  FAILED: { label: 'Failed', color: 'error', icon: <ErrorOutlineIcon /> },
  CANCELLED: { label: 'Not completed', color: 'default', icon: <CancelOutlinedIcon /> },
};

/** ৳ with up to 2 decimals: 800 → ৳800, 41.5 → ৳41.50 */
const taka = (s: string | number) => {
  const n = Number(s);
  return `৳${new Intl.NumberFormat('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n)}`;
};
/** tiles: 12,900 → ৳12.9K */
const takaCompact = (s: string) => `৳${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(s))}`;
const pct = (s: string) => `${Number(s)}%`;

/** SSLCommerz card_type ("BKASH-BKash", "VISA-Dutch Bangla") → how people write it */
const METHODS: Record<string, string> = { BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket', UPAY: 'Upay', VISA: 'Visa', MASTER: 'Mastercard', AMEX: 'Amex', DBBLMOBILEB: 'Rocket' };
const methodName = (v: string | null) => {
  if (!v) return '—';
  const key = v.split('-')[0]!.toUpperCase();
  return METHODS[key] ?? key.charAt(0) + key.slice(1).toLowerCase();
};

type Period = 'this_month' | 'last_month' | 'last_30';

/** Period bounds in Bangladesh time (UTC+6, no daylight saving), as ISO instants. */
function periodRange(p: Period): { from: string; to: string; label: string } {
  const dhakaNow = new Date(Date.now() + 6 * 3_600_000);
  const y = dhakaNow.getUTCFullYear();
  const m = dhakaNow.getUTCMonth();
  const at = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 1) - 6 * 3_600_000).toISOString();
  if (p === 'this_month') return { from: at(y, m), to: at(y, m + 1), label: 'this month' };
  if (p === 'last_month') return { from: at(y, m - 1), to: at(y, m), label: 'last month' };
  return { from: new Date(Date.now() - 30 * 86_400_000).toISOString(), to: new Date(Date.now() + 60_000).toISOString(), label: 'the last 30 days' };
}

export function PaymentsPage() {
  const [period, setPeriod] = useState<Period>('this_month');
  const range = useMemo(() => periodRange(period), [period]);
  const summary = usePaymentSummary(range.from, range.to);
  const [toast, showToast] = useToast();

  return (
    <>
      <PageHeader
        title="Payments"
        subtitle="Online visit fees paid through SSLCommerz. Clinic visits are paid at the clinic and are not here. Times are Bangladesh time."
      />
      <CommissionCard onSaved={showToast} />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 4, mb: 2, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <Typography variant="h6" component="h2">
          Money for {range.label}
        </Typography>
        <ToggleButtonGroup exclusive size="small" value={period} onChange={(_e, v: Period | null) => v && setPeriod(v)} aria-label="Period">
          <ToggleButton value="this_month">This month</ToggleButton>
          <ToggleButton value="last_month">Last month</ToggleButton>
          <ToggleButton value="last_30">Last 30 days</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <QueryState loading={summary.isPending} error={summary.error} onRetry={() => summary.refetch()}>
        {summary.data ? <SummaryView data={summary.data} /> : null}
      </QueryState>

      <Typography variant="h6" component="h2" sx={{ mt: 4, mb: 2 }}>
        All payments
      </Typography>
      <PaymentsGrid onRefunded={showToast} />
      {toast}
    </>
  );
}

// ───────── Commission ─────────

function CommissionCard({ onSaved }: { onSaved: (msg: string) => void }) {
  const q = useCommission();
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <CardContent>
        <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
          {q.data ? (
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} divider={<Divider flexItem orientation="vertical" />}>
              <Box sx={{ minWidth: 260 }}>
                <Typography variant="body2" color="text.secondary">
                  Platform commission
                </Typography>
                <Typography variant="h3" component="p" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', my: 0.5 }}>
                  {pct(q.data.percent)}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {q.data.current
                    ? `of each online visit fee · since ${fmtDate(q.data.current.createdAt)}`
                    : 'Not set yet: doctors get the whole fee'}
                </Typography>
                <Button variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => setOpen(true)}>
                  Change commission
                </Button>
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Changes
                </Typography>
                {q.data.history.length ? (
                  <Stack spacing={1}>
                    {q.data.history.slice(0, 5).map((r) => (
                      <Stack key={r.id} direction="row" spacing={2} sx={{ alignItems: 'baseline' }}>
                        <Typography sx={{ fontWeight: 600, minWidth: 56, fontVariantNumeric: 'tabular-nums' }}>{pct(r.percent)}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                          {fmtDateTime(r.createdAt)} · {r.createdBy.fullName}
                          {r.note ? ` · ${r.note}` : ''}
                        </Typography>
                      </Stack>
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No commission has been set.
                  </Typography>
                )}
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  A change applies to payments made from then on. Earlier payments keep the rate they were made at.
                </Typography>
              </Box>
            </Stack>
          ) : null}
        </QueryState>
      </CardContent>
      {q.data ? (
        <CommissionDialog
          open={open}
          current={Number(q.data.percent)}
          onClose={() => setOpen(false)}
          onSaved={(p) => {
            setOpen(false);
            onSaved(`Commission set to ${p}%`);
          }}
        />
      ) : null}
    </Card>
  );
}

const EXAMPLE_FEE = 800;

function CommissionDialog({ open, current, onClose, onSaved }: { open: boolean; current: number; onClose: () => void; onSaved: (p: number) => void }) {
  const save = useSetCommission();
  const [value, setValue] = useState(String(current));
  const [note, setNote] = useState('');
  const n = Number(value);
  const invalid = value.trim() === '' || !Number.isFinite(n) || n < 0 || n > 50 || Math.round(n * 100) !== n * 100;
  const commission = invalid ? 0 : Math.round(EXAMPLE_FEE * n) / 100;

  const submit = () => {
    if (invalid) return;
    save.mutate({ percent: n, note: note.trim() || undefined }, { onSuccess: () => onSaved(n) });
  };

  return (
    <Dialog
      open={open}
      onClose={save.isPending ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{ transition: { onEnter: () => (setValue(String(current)), setNote(''), save.reset()) } }}>
      <DialogTitle>Change commission</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
        <TextField
          label="Commission"
          type="number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          error={invalid}
          helperText={invalid ? 'Between 0 and 50, up to 2 decimals' : `On a ${taka(EXAMPLE_FEE)} fee: ${taka(commission)} to the platform, ${taka(EXAMPLE_FEE - commission)} to the doctor`}
          slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> }, htmlInput: { min: 0, max: 50, step: 0.5 } }}
          autoFocus
        />
        <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why the rate changes" slotProps={{ htmlInput: { maxLength: 255 } }} />
        <Alert severity="info" variant="outlined">
          Applies to payments made from now on. Payments already made keep their rate. Tell doctors before you change it.
        </Alert>
        {save.error ? <Alert severity="error">{save.error.message}</Alert> : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={invalid || save.isPending || n === current}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ───────── Summary ─────────

function Tile({ label, value, exact, note }: { label: string; value: string; exact: string; note?: string }) {
  return (
    <Card>
      <CardContent>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Tooltip title={exact} placement="bottom-start">
          <Typography variant="h5" component="p" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', width: 'fit-content' }}>
            {value}
          </Typography>
        </Tooltip>
        {note ? (
          <Typography variant="body2" color="text.secondary">
            {note}
          </Typography>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SummaryView({ data }: { data: PaymentSummary }) {
  const t = data.totals;
  const columns: GridColDef<PaymentSummary['doctors'][number]>[] = [
    { field: 'doctorName', headerName: 'Doctor', flex: 1, minWidth: 180 },
    { field: 'paidCount', headerName: 'Paid visits', width: 110, type: 'number' },
    { field: 'gross', headerName: 'Paid by patients', width: 150, type: 'number', valueGetter: Number, valueFormatter: (v: number) => taka(v) },
    { field: 'commission', headerName: 'Commission', width: 130, type: 'number', valueGetter: Number, valueFormatter: (v: number) => taka(v) },
    { field: 'doctorShare', headerName: "Doctor's share", width: 140, type: 'number', valueGetter: Number, valueFormatter: (v: number) => taka(v) },
    {
      field: 'refunded',
      headerName: 'Refunded',
      width: 140,
      type: 'number',
      valueGetter: Number,
      valueFormatter: (v: number, r) => (r.refundCount ? `${taka(v)} (${r.refundCount})` : '—'),
    },
  ];

  return (
    <>
      {data.pendingRefunds ? (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {data.pendingRefunds === 1
            ? '1 refund is waiting: the gateway did not accept it after several tries. Retry it in the list below, or refund it by hand from the SSLCommerz merchant panel.'
            : `${data.pendingRefunds} refunds are waiting: the gateway did not accept them after several tries. Retry them in the list below, or refund them by hand from the SSLCommerz merchant panel.`}
        </Alert>
      ) : null}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, mb: 2 }}>
        <Tile label="Paid by patients" value={takaCompact(t.gross)} exact={taka(t.gross)} note={`${fmtNumber(t.paidCount)} visits`} />
        <Tile label="Platform commission" value={takaCompact(t.commission)} exact={taka(t.commission)} />
        <Tile label="Doctors' share" value={takaCompact(t.doctorShare)} exact={taka(t.doctorShare)} note="to pay out" />
        <Tile label="Refunded" value={takaCompact(t.refunded)} exact={taka(t.refunded)} note={`${fmtNumber(t.refundCount)} payments`} />
        <Tile label="Gateway fees" value={takaCompact(t.gatewayFees)} exact={taka(t.gatewayFees)} note="kept by SSLCommerz" />
      </Box>
      <Card>
        <DataGrid
          rows={data.doctors}
          getRowId={(r) => r.doctorId}
          columns={columns}
          autoHeight
          disableRowSelectionOnClick
          hideFooter={data.doctors.length <= 10}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          pageSizeOptions={[10, 25]}
          localeText={{ noRowsLabel: 'No payments in this period' }}
          sx={{ border: 0 }}
        />
      </Card>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        Doctor&apos;s share is the fee minus the commission; paying doctors out is done outside the dashboard for now. Gateway fees come out of what
        reaches the platform.
      </Typography>
    </>
  );
}

// ───────── List ─────────

function PaymentsGrid({ onRefunded }: { onRefunded: (msg: string) => void }) {
  const q = usePayments();
  const retry = useRetryRefund();
  const [status, setStatus] = useState<PaymentStatus | 'all'>('all');
  const rows = useMemo(() => (q.data ?? []).filter((p) => status === 'all' || p.status === status), [q.data, status]);

  const columns: GridColDef<AdminPayment>[] = [
    {
      field: 'createdAt',
      headerName: 'Time',
      width: 165,
      type: 'dateTime',
      valueGetter: (_v, r) => new Date(r.paidAt ?? r.createdAt),
      valueFormatter: (_v, r) => fmtDateTime(r.paidAt ?? r.createdAt),
    },
    { field: 'doctor', headerName: 'Doctor', flex: 1, minWidth: 150, valueGetter: (_v, r) => r.appointment.doctor.fullName },
    { field: 'patient', headerName: 'Patient', width: 115, valueGetter: (_v, r) => r.appointment.patient.label },
    { field: 'amount', headerName: 'Fee', width: 85, type: 'number', valueGetter: Number, valueFormatter: (v: number) => taka(v) },
    {
      field: 'commissionAmount',
      headerName: 'Commission',
      width: 125,
      type: 'number',
      valueGetter: Number,
      valueFormatter: (v: number, r) => `${taka(v)} (${pct(r.commissionPercent)})`,
    },
    { field: 'method', headerName: 'Paid with', width: 100, valueFormatter: (v: string | null) => methodName(v) },
    {
      field: 'status',
      headerName: 'Status',
      width: 150,
      renderCell: ({ row }) => {
        const s = STATUS[row.status];
        const why = row.refund ? [row.refund.reason, row.refund.error].filter(Boolean).join(' · ') : row.failureReason;
        const chip = <StatusChip label={s.label} color={s.color} icon={s.icon} />;
        return why ? (
          <Tooltip title={why}>
            <span>{chip}</span>
          </Tooltip>
        ) : (
          chip
        );
      },
    },
    {
      field: 'actions',
      headerName: '',
      width: 130,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) =>
        row.status === 'REFUND_PENDING' ? (
          <Button
            size="small"
            startIcon={<ReplayIcon />}
            disabled={retry.isPending}
            onClick={() => retry.mutate(row.id, { onSuccess: (p) => onRefunded(p.status === 'REFUNDED' ? `Refund of ${taka(p.amount)} sent` : 'Refund asked again') })}>
            Retry refund
          </Button>
        ) : null,
    },
  ];

  return (
    <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
      {retry.error ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {retry.error.message}
        </Alert>
      ) : null}
      <TextField select size="small" label="Status" value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus | 'all')} sx={{ minWidth: 200, mb: 2 }}>
        <MenuItem value="all">All statuses</MenuItem>
        {(Object.keys(STATUS) as PaymentStatus[]).map((s) => (
          <MenuItem key={s} value={s}>
            {STATUS[s].label}
          </MenuItem>
        ))}
      </TextField>
      <Card>
        <DataGrid
          rows={rows}
          columns={columns}
          autoHeight
          disableRowSelectionOnClick
          showToolbar
          initialState={{ pagination: { paginationModel: { pageSize: 25 } }, sorting: { sortModel: [{ field: 'createdAt', sort: 'desc' }] } }}
          pageSizeOptions={[10, 25, 50, 100]}
          slotProps={{ toolbar: { showQuickFilter: true } }}
          localeText={{ noRowsLabel: 'No payments for this filter' }}
          sx={{ border: 0 }}
        />
      </Card>
    </QueryState>
  );
}
