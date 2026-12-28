import { zodResolver } from '@hookform/resolvers/zod';
import AddIcon from '@mui/icons-material/Add';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import RestoreIcon from '@mui/icons-material/Restore';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import {
  Alert,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { useClinics, useSaveClinic, useSaveSpecialty, useSetClinicStatus, useSpecialties } from '@/api/queries';
import type { Clinic, Specialty } from '@/api/types';
import { PageHeader, QueryState, StatusChip } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { useToast } from '@/components/useToast';
import { fmtNumber, fmtPhone } from '@/theme';

// ───────── specialties ─────────

const specialtySchema = z.object({
  nameEn: z.string().trim().min(2, 'Enter the English name').max(60),
  nameBn: z.string().trim().min(2, 'Enter the Bangla name').max(60),
  active: z.boolean(),
});
type SpecialtyForm = z.infer<typeof specialtySchema>;

function SpecialtyDialog({ open, value, onClose, onSaved }: { open: boolean; value: Specialty | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const save = useSaveSpecialty();
  const [error, setError] = useState<string | null>(null);
  const { register, control, handleSubmit, reset, formState } = useForm<SpecialtyForm>({ resolver: zodResolver(specialtySchema) });

  useEffect(() => {
    if (open) {
      reset({ nameEn: value?.nameEn ?? '', nameBn: value?.nameBn ?? '', active: value?.active ?? true });
      setError(null);
    }
  }, [open, value, reset]);

  const submit = handleSubmit(async (v) => {
    try {
      const s = await save.mutateAsync({ id: value?.id ?? null, ...v });
      onSaved(`${s.nameEn} saved`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit} noValidate>
        <DialogTitle>{value ? 'Edit specialty' : 'Add specialty'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField {...register('nameEn')} label="Name (English)" autoFocus error={!!formState.errors.nameEn} helperText={formState.errors.nameEn?.message} />
          <TextField {...register('nameBn')} label="নাম (বাংলা)" error={!!formState.errors.nameBn} helperText={formState.errors.nameBn?.message} />
          <Controller
            control={control}
            name="active"
            render={({ field }) => (
              <FormControlLabel control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} label="Show to patients" />
            )}
          />
          {error ? <Alert severity="error">{error}</Alert> : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={formState.isSubmitting}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function SpecialtiesTab({ notify }: { notify: (m: string) => void }) {
  const q = useSpecialties();
  const [editing, setEditing] = useState<Specialty | null | 'new'>(null);
  const columns: GridColDef<Specialty>[] = [
    { field: 'nameEn', headerName: 'Specialty', flex: 1, minWidth: 160 },
    { field: 'nameBn', headerName: 'বাংলা', flex: 1, minWidth: 140 },
    { field: 'doctorCount', headerName: 'Doctors', width: 110, type: 'number' },
    {
      field: 'active',
      headerName: 'Visibility',
      width: 170,
      renderCell: ({ value }) =>
        value ? <StatusChip label="Shown" color="success" icon={<CheckCircleOutlineIcon />} /> : <StatusChip label="Hidden" color="default" icon={<VisibilityOffOutlinedIcon />} />,
    },
    {
      field: 'edit',
      headerName: '',
      width: 70,
      sortable: false,
      renderCell: ({ row }) => (
        <Tooltip title="Edit">
          <IconButton size="small" onClick={() => setEditing(row)} aria-label={`Edit ${row.nameEn}`}>
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ),
    },
  ];
  return (
    <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>
          Add specialty
        </Button>
      </Stack>
      <Card>
        <DataGrid rows={q.data ?? []} columns={columns} autoHeight disableRowSelectionOnClick hideFooter sx={{ border: 0 }} />
      </Card>
      <SpecialtyDialog open={editing !== null} value={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={notify} />
    </QueryState>
  );
}

// ───────── clinics ─────────

const clinicSchema = z.object({
  name: z.string().trim().min(3, 'Enter the clinic name').max(120),
  area: z.string().trim().min(3, 'Enter the area, e.g. Dhanmondi, Dhaka').max(80),
  address: z.string().trim().min(5, 'Enter the address').max(200),
  phone: z
    .string()
    .trim()
    .regex(/^\+?880\d{9,10}$|^0\d{9,10}$/, 'Enter a Bangladeshi phone number, e.g. 01711000111 or 09613787801')
    .transform((p) => (p.startsWith('+') ? p : p.startsWith('880') ? `+${p}` : `+88${p}`)),
});
type ClinicFormIn = z.input<typeof clinicSchema>;
type ClinicFormOut = z.output<typeof clinicSchema>;

function ClinicDialog({ open, value, onClose, onSaved }: { open: boolean; value: Clinic | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const save = useSaveClinic();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState } = useForm<ClinicFormIn, unknown, ClinicFormOut>({ resolver: zodResolver(clinicSchema) });

  useEffect(() => {
    if (open) {
      reset({ name: value?.name ?? '', area: value?.area ?? '', address: value?.address ?? '', phone: value?.phone ?? '' });
      setError(null);
    }
  }, [open, value, reset]);

  const submit = handleSubmit(async (v) => {
    try {
      const c = await save.mutateAsync({ id: value?.id ?? null, ...v });
      onSaved(`${c.name} saved`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate>
        <DialogTitle>{value ? 'Edit clinic' : 'Add clinic'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField {...register('name')} label="Clinic or hospital name" autoFocus error={!!formState.errors.name} helperText={formState.errors.name?.message} />
          <TextField {...register('area')} label="Area" error={!!formState.errors.area} helperText={formState.errors.area?.message} />
          <TextField {...register('address')} label="Address" error={!!formState.errors.address} helperText={formState.errors.address?.message} />
          <TextField {...register('phone')} label="Phone" error={!!formState.errors.phone} helperText={formState.errors.phone?.message} />
          {error ? <Alert severity="error">{error}</Alert> : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={formState.isSubmitting}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function ClinicsTab({ notify }: { notify: (m: string) => void }) {
  const q = useClinics();
  const setStatus = useSetClinicStatus();
  const [editing, setEditing] = useState<Clinic | null | 'new'>(null);
  const [toggling, setToggling] = useState<Clinic | null>(null);
  const deactivating = toggling?.status === 'active';

  const columns: GridColDef<Clinic>[] = [
    { field: 'name', headerName: 'Clinic', flex: 1.2, minWidth: 200 },
    { field: 'area', headerName: 'Area', flex: 1, minWidth: 150 },
    { field: 'phone', headerName: 'Phone', width: 160, valueFormatter: (v: string) => fmtPhone(v) },
    { field: 'doctorCount', headerName: 'Doctors', width: 100, type: 'number', valueFormatter: (v: number) => fmtNumber(v) },
    {
      field: 'status',
      headerName: 'Status',
      width: 140,
      renderCell: ({ value }) =>
        value === 'active' ? <StatusChip label="Active" color="success" icon={<CheckCircleOutlineIcon />} /> : <StatusChip label="Inactive" color="default" icon={<BlockIcon />} />,
    },
    {
      field: 'actions',
      headerName: '',
      width: 180,
      sortable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" sx={{ alignItems: 'center', height: '100%' }}>
          <Tooltip title="Edit">
            <IconButton size="small" onClick={() => setEditing(row)} aria-label={`Edit ${row.name}`}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {row.status === 'active' ? (
            <Button size="small" color="error" startIcon={<BlockIcon />} onClick={() => setToggling(row)}>
              Deactivate
            </Button>
          ) : (
            <Button size="small" startIcon={<RestoreIcon />} onClick={() => setToggling(row)}>
              Activate
            </Button>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>
          Add clinic
        </Button>
      </Stack>
      <Card>
        <DataGrid rows={q.data ?? []} columns={columns} autoHeight disableRowSelectionOnClick hideFooter sx={{ border: 0 }} />
      </Card>
      <ClinicDialog open={editing !== null} value={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={notify} />
      <ReasonDialog
        open={!!toggling}
        title={deactivating ? `Deactivate ${toggling?.name}?` : `Activate ${toggling?.name}?`}
        description={deactivating ? 'Patients can no longer book at this clinic. Existing appointments stay as they are.' : 'Patients can book at this clinic again.'}
        actionLabel={deactivating ? 'Deactivate' : 'Activate'}
        danger={deactivating}
        onClose={() => setToggling(null)}
        onSubmit={async (reason) => {
          const c = await setStatus.mutateAsync({ id: toggling!.id, status: deactivating ? 'inactive' : 'active', reason });
          notify(`${c.name} ${c.status === 'active' ? 'activated' : 'deactivated'}`);
        }}
      />
    </QueryState>
  );
}

export function ClinicsPage() {
  const [tab, setTab] = useState<'clinics' | 'specialties'>('clinics');
  const [toast, notify] = useToast();
  return (
    <>
      <PageHeader title="Clinics & specialties" subtitle="Places doctors work at, and the specialties patients can search by." />
      <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="clinics" label="Clinics" />
        <Tab value="specialties" label="Specialties" />
      </Tabs>
      {tab === 'clinics' ? <ClinicsTab notify={notify} /> : <SpecialtiesTab notify={notify} />}
      {toast}
    </>
  );
}
