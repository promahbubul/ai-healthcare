import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import RestoreIcon from '@mui/icons-material/Restore';
import { Alert, Button, Card, MenuItem, Snackbar, Stack, TextField } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { useMemo, useState } from 'react';

import { useSetUserStatus, useUsers } from '@/api/queries';
import type { AdminUser, Role, UserStatus } from '@/api/types';
import { PageHeader, QueryState, StatusChip } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { fmtDate, fmtDateTime, fmtPhone } from '@/theme';

const ROLE_LABEL: Record<Role, string> = { patient: 'Patient', doctor: 'Doctor', admin: 'Admin' };

export function userStatusChip(s: UserStatus) {
  if (s === 'active') return <StatusChip label="Active" color="success" icon={<CheckCircleOutlineIcon />} />;
  if (s === 'suspended') return <StatusChip label="Suspended" color="error" icon={<BlockIcon />} />;
  return <StatusChip label="Pending verification" color="warning" icon={<HourglassEmptyIcon />} />;
}

export function UsersPage() {
  const q = useUsers();
  const setStatus = useSetUserStatus();
  const [role, setRole] = useState<Role | 'all'>('all');
  const [status, setStatusFilter] = useState<UserStatus | 'all'>('all');
  const [target, setTarget] = useState<AdminUser | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  const rows = useMemo(
    () => (q.data ?? []).filter((u) => (role === 'all' || u.role === role) && (status === 'all' || u.status === status)),
    [q.data, role, status],
  );

  const columns: GridColDef<AdminUser>[] = [
    { field: 'name', headerName: 'Name', flex: 1.2, minWidth: 170 },
    { field: 'role', headerName: 'Role', width: 110, valueFormatter: (v: Role) => ROLE_LABEL[v] },
    { field: 'phone', headerName: 'Phone', width: 160, valueFormatter: (v: string) => fmtPhone(v) },
    { field: 'email', headerName: 'Email', flex: 1, minWidth: 180, valueFormatter: (v: string | null) => v ?? '—' },
    { field: 'status', headerName: 'Status', width: 190, renderCell: (p) => userStatusChip(p.value) },
    { field: 'createdAt', headerName: 'Joined', width: 130, type: 'dateTime', valueGetter: (v: string) => new Date(v), valueFormatter: (_v, r) => fmtDate(r.createdAt) },
    {
      field: 'lastActiveAt',
      headerName: 'Last active',
      width: 180,
      type: 'dateTime',
      valueGetter: (v: string | null) => (v ? new Date(v) : null),
      valueFormatter: (_v, r) => fmtDateTime(r.lastActiveAt),
    },
    {
      field: 'actions',
      headerName: '',
      width: 140,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) =>
        row.role === 'admin' ? null : row.status === 'suspended' ? (
          <Button size="small" startIcon={<RestoreIcon />} onClick={() => setTarget(row)}>
            Reactivate
          </Button>
        ) : (
          <Button size="small" color="error" startIcon={<BlockIcon />} onClick={() => setTarget(row)}>
            Suspend
          </Button>
        ),
    },
  ];

  const suspending = target?.status !== 'suspended';

  return (
    <>
      <PageHeader title="Users" subtitle="Patients, doctors and admins. Suspending blocks sign-in; it does not delete any data." />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <TextField select size="small" label="Role" value={role} onChange={(e) => setRole(e.target.value as Role | 'all')} sx={{ minWidth: 160 }}>
            <MenuItem value="all">All roles</MenuItem>
            <MenuItem value="patient">Patients</MenuItem>
            <MenuItem value="doctor">Doctors</MenuItem>
            <MenuItem value="admin">Admins</MenuItem>
          </TextField>
          <TextField select size="small" label="Status" value={status} onChange={(e) => setStatusFilter(e.target.value as UserStatus | 'all')} sx={{ minWidth: 200 }}>
            <MenuItem value="all">All statuses</MenuItem>
            <MenuItem value="active">Active</MenuItem>
            <MenuItem value="pending">Pending verification</MenuItem>
            <MenuItem value="suspended">Suspended</MenuItem>
          </TextField>
        </Stack>
        <Card>
          <DataGrid
            rows={rows}
            columns={columns}
            autoHeight
            disableRowSelectionOnClick
            showToolbar
            initialState={{ pagination: { paginationModel: { pageSize: 25 } }, sorting: { sortModel: [{ field: 'createdAt', sort: 'desc' }] } }}
            pageSizeOptions={[10, 25, 50, 100]}
            slotProps={{ toolbar: { showQuickFilter: true, quickFilterProps: { debounceMs: 250 } } }}
            sx={{ border: 0 }}
          />
        </Card>
      </QueryState>

      <ReasonDialog
        open={!!target}
        title={suspending ? `Suspend ${target?.name}?` : `Reactivate ${target?.name}?`}
        description={
          suspending
            ? 'They will be signed out and cannot sign in until reactivated. Their records and appointments are kept.'
            : 'They will be able to sign in again.'
        }
        actionLabel={suspending ? 'Suspend' : 'Reactivate'}
        danger={suspending}
        onClose={() => setTarget(null)}
        onSubmit={async (reason) => {
          const u = await setStatus.mutateAsync({ id: target!.id, status: suspending ? 'suspended' : 'active', reason });
          setSnack(`${u.name} ${suspending ? 'suspended' : 'reactivated'}`);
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
