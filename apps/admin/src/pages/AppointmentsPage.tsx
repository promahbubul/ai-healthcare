import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined';
import { Alert, Box, Card, CardContent, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { useMemo, useState } from 'react';

import { useAppointments } from '@/api/queries';
import type { AdminAppointment, AppointmentStatus } from '@/api/types';
import { PageHeader, QueryState, StatusChip } from '@/components/common';
import { fmtDateTime, fmtNumber, TIME_ZONE } from '@/theme';

type Period = 'today' | 'upcoming' | 'past14' | 'all';

const STATUS: Record<AppointmentStatus, { label: string; color: 'primary' | 'success' | 'default' | 'warning'; icon: React.ReactElement }> = {
  booked: { label: 'Booked', color: 'primary', icon: <EventOutlinedIcon /> },
  completed: { label: 'Completed', color: 'success', icon: <CheckCircleOutlineIcon /> },
  cancelled: { label: 'Cancelled', color: 'default', icon: <CancelOutlinedIcon /> },
  no_show: { label: 'No-show', color: 'warning', icon: <PersonOffOutlinedIcon /> },
};

const dhakaDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(d); // YYYY-MM-DD

export function AppointmentsPage() {
  const q = useAppointments();
  const [period, setPeriod] = useState<Period>('today');
  const [status, setStatus] = useState<AppointmentStatus | 'all'>('all');

  const rows = useMemo(() => {
    const now = Date.now();
    const today = dhakaDay(new Date());
    return (q.data ?? []).filter((a) => {
      const t = new Date(a.startsAt).getTime();
      const inPeriod =
        period === 'all' ||
        (period === 'today' && dhakaDay(new Date(a.startsAt)) === today) ||
        (period === 'upcoming' && t >= now) ||
        (period === 'past14' && t < now && t >= now - 14 * 86_400_000);
      return inPeriod && (status === 'all' || a.status === status);
    });
  }, [q.data, period, status]);

  const summary = useMemo(() => {
    const by = (s: AppointmentStatus) => rows.filter((a) => a.status === s).length;
    return { booked: by('booked'), completed: by('completed'), cancelled: by('cancelled'), noShow: by('no_show') };
  }, [rows]);

  const columns: GridColDef<AdminAppointment>[] = [
    {
      field: 'startsAt',
      headerName: 'Time',
      width: 190,
      type: 'dateTime',
      valueGetter: (v: string) => new Date(v),
      valueFormatter: (_v, r) => fmtDateTime(r.startsAt),
    },
    { field: 'doctorName', headerName: 'Doctor', flex: 1, minWidth: 170 },
    { field: 'specialty', headerName: 'Specialty', width: 160 },
    { field: 'patientLabel', headerName: 'Patient', width: 140 },
    { field: 'type', headerName: 'Type', width: 110, valueFormatter: (v: AdminAppointment['type']) => (v === 'video' ? 'Video' : 'In person') },
    { field: 'fee', headerName: 'Fee (৳)', width: 100, type: 'number', valueFormatter: (v: number) => fmtNumber(v) },
    {
      field: 'status',
      headerName: 'Status',
      width: 150,
      renderCell: ({ value }) => {
        const s = STATUS[value as AppointmentStatus];
        return <StatusChip label={s.label} color={s.color} icon={s.icon} />;
      },
    },
  ];

  return (
    <>
      <PageHeader title="Appointments" subtitle="Monitor bookings across all doctors. Times are Bangladesh time." />
      <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
        Patients are shown by a masked ID, and the reason for the visit is not shown. Opening a patient&apos;s clinical data needs a
        logged, justified request.
      </Alert>
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2, alignItems: { md: 'center' } }}>
          <ToggleButtonGroup exclusive size="small" value={period} onChange={(_e, v: Period | null) => v && setPeriod(v)} aria-label="Period">
            <ToggleButton value="today">Today</ToggleButton>
            <ToggleButton value="upcoming">Upcoming</ToggleButton>
            <ToggleButton value="past14">Past 14 days</ToggleButton>
            <ToggleButton value="all">All</ToggleButton>
          </ToggleButtonGroup>
          <TextField select size="small" label="Status" value={status} onChange={(e) => setStatus(e.target.value as AppointmentStatus | 'all')} sx={{ minWidth: 180 }}>
            <MenuItem value="all">All statuses</MenuItem>
            {(Object.keys(STATUS) as AppointmentStatus[]).map((s) => (
              <MenuItem key={s} value={s}>
                {STATUS[s].label}
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, mb: 2 }}>
          {[
            { label: 'Booked', value: summary.booked },
            { label: 'Completed', value: summary.completed },
            { label: 'Cancelled', value: summary.cancelled },
            { label: 'No-show', value: summary.noShow },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent>
                <Typography variant="body2" color="text.secondary">
                  {s.label}
                </Typography>
                <Typography variant="h5" component="p" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {fmtNumber(s.value)}
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Box>

        <Card>
          <DataGrid
            rows={rows}
            columns={columns}
            autoHeight
            disableRowSelectionOnClick
            showToolbar
            initialState={{ pagination: { paginationModel: { pageSize: 25 } }, sorting: { sortModel: [{ field: 'startsAt', sort: 'desc' }] } }}
            pageSizeOptions={[10, 25, 50, 100]}
            slotProps={{ toolbar: { showQuickFilter: true } }}
            localeText={{ noRowsLabel: 'No appointments for these filters' }}
            sx={{ border: 0 }}
          />
        </Card>
      </QueryState>
    </>
  );
}
