import { Card, Chip } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';

import { useAuditLogs } from '@/api/queries';
import type { AuditLog } from '@/api/types';
import { PageHeader, QueryState } from '@/components/common';
import { fmtDateTime } from '@/theme';

const columns: GridColDef<AuditLog>[] = [
  { field: 'at', headerName: 'Time', width: 190, type: 'dateTime', valueGetter: (v: string) => new Date(v), valueFormatter: (_v, r) => fmtDateTime(r.at) },
  { field: 'actor', headerName: 'Who', width: 160 },
  {
    field: 'action',
    headerName: 'Action',
    width: 210,
    renderCell: ({ value }) => <Chip size="small" variant="outlined" label={value as string} sx={{ fontFamily: 'monospace', fontWeight: 500 }} />,
  },
  { field: 'target', headerName: 'Target', flex: 1, minWidth: 180 },
  { field: 'detail', headerName: 'Reason / detail', flex: 1.4, minWidth: 220 },
  { field: 'ip', headerName: 'IP', width: 140 },
];

export function AuditLogPage() {
  const q = useAuditLogs();
  return (
    <>
      <PageHeader title="Audit log" subtitle="Every admin action, newest first. Entries cannot be edited or deleted." />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Card>
          <DataGrid
            rows={q.data ?? []}
            columns={columns}
            autoHeight
            disableRowSelectionOnClick
            showToolbar
            initialState={{ pagination: { paginationModel: { pageSize: 25 } }, sorting: { sortModel: [{ field: 'at', sort: 'desc' }] } }}
            pageSizeOptions={[25, 50, 100]}
            slotProps={{ toolbar: { showQuickFilter: true } }}
            sx={{ border: 0 }}
          />
        </Card>
      </QueryState>
    </>
  );
}
