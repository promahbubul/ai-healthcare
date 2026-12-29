import { zodResolver } from '@hookform/resolvers/zod';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import RefreshIcon from '@mui/icons-material/Refresh';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  FormLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { useAddDoctor, useSpecialties, useUploadPaper } from '@/api/queries';
import type { DocumentKind, DoctorVerification } from '@/api/types';
import { DOC_LABEL } from '@/labels';

/** 10 characters with an upper case letter, a lower case letter and a digit; no look-alikes such as 0/O or 1/l */
function temporaryPassword() {
  const upper = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digit = '23456789';
  const all = upper + lower + digit;
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [pick(upper), pick(lower), pick(digit), ...Array.from({ length: 7 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const schema = z
  .object({
    fullName: z.string().trim().min(3, 'Enter the doctor’s full name').max(150),
    phone: z
      .string()
      .trim()
      .regex(/^\+?880\d{10}$|^01\d{9}$/, 'Enter a Bangladeshi mobile number, e.g. 01711000111')
      .transform((p) => (p.startsWith('+') ? p : p.startsWith('880') ? `+${p}` : `+88${p}`)),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .refine((e) => e === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e), 'Enter a valid email, or leave it empty'),
    bmdcNumber: z.string().trim().min(3, 'Enter the BMDC registration number').max(100),
    specialtyId: z.string().min(1, 'Choose a specialty'),
    experienceYears: z.coerce.number().int('Whole years').min(0).max(70),
    consultationFee: z.coerce.number().min(0, 'Fee cannot be negative').max(1_000_000),
    languages: z.array(z.string()).min(1, 'Choose at least one language'),
    isSpecialist: z.boolean(),
    specialistDegree: z.string().trim().max(150),
    temporaryPassword: z
      .string()
      .min(8, 'At least 8 characters')
      .max(128)
      .regex(/[a-z]/, 'Needs a lower case letter')
      .regex(/[A-Z]/, 'Needs an upper case letter')
      .regex(/\d/, 'Needs a number'),
  })
  .refine((d) => !d.isSpecialist || d.specialistDegree.length >= 2, { message: 'Name the degree, e.g. FCPS (Medicine)', path: ['specialistDegree'] });
type FormIn = z.input<typeof schema>;
type FormOut = z.output<typeof schema>;

const PAPERS: DocumentKind[] = ['bmdc_certificate', 'nid_front', 'nid_back', 'specialist_degree'];
const LANGUAGES = [
  { code: 'BN', label: 'বাংলা' },
  { code: 'EN', label: 'English' },
];

/**
 * Add a doctor who came in person with their papers. The account gets a temporary
 * password the doctor changes on first login; the application then waits in
 * Pending like any other, and stays unapproved until every required paper is in.
 */
export function AddDoctorDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (v: DoctorVerification) => void }) {
  const specialties = useSpecialties();
  const add = useAddDoctor();
  const upload = useUploadPaper();
  const [files, setFiles] = useState<Partial<Record<DocumentKind, File>>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ v: DoctorVerification; password: string; failed: string[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const { register, control, handleSubmit, reset, setValue, formState } = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(schema) });
  const isSpecialist = useWatch({ control, name: 'isSpecialist' });

  useEffect(() => {
    if (open) {
      reset({
        fullName: '',
        phone: '',
        email: '',
        bmdcNumber: '',
        specialtyId: '',
        experienceYears: 0,
        consultationFee: 500,
        languages: ['BN'],
        isSpecialist: false,
        specialistDegree: '',
        temporaryPassword: temporaryPassword(),
      });
      setFiles({});
      setError(null);
      setDone(null);
      setCopied(false);
    }
  }, [open, reset]);

  const submit = handleSubmit(async (f) => {
    setError(null);
    try {
      const v = await add.mutateAsync({
        fullName: f.fullName,
        phone: f.phone,
        email: f.email || null,
        temporaryPassword: f.temporaryPassword,
        bmdcNumber: f.bmdcNumber,
        specialtyId: f.specialtyId,
        experienceYears: f.experienceYears,
        consultationFee: f.consultationFee,
        languages: f.languages,
        isSpecialist: f.isSpecialist,
        specialistDegree: f.isSpecialist ? f.specialistDegree : null,
      });
      // papers chosen now; the rest can be added later from the application
      const failed: string[] = [];
      for (const kind of PAPERS) {
        const file = files[kind];
        if (!file || (kind === 'specialist_degree' && !f.isSpecialist)) continue;
        try {
          await upload.mutateAsync({ v, kind, file });
        } catch (e) {
          failed.push(`${DOC_LABEL[kind]}: ${(e as Error).message}`);
        }
      }
      setDone({ v, password: f.temporaryPassword, failed });
      onAdded(v);
    } catch (e) {
      setError((e as Error).message);
    }
  });

  const busy = formState.isSubmitting;
  const shownPapers = PAPERS.filter((k) => k !== 'specialist_degree' || isSpecialist);

  if (done) {
    return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
        <DialogTitle>{done.v.doctorName} added</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2 }}>
          <Typography>
            Give the doctor this temporary password in person. They sign in with their phone number and must choose their own password before
            anything else.
          </Typography>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Box sx={{ fontFamily: 'monospace', fontSize: 22, letterSpacing: 2, px: 2, py: 1, borderRadius: 1, bgcolor: 'action.hover' }}>{done.password}</Box>
            <Button
              startIcon={<ContentCopyIcon />}
              onClick={() => {
                void navigator.clipboard?.writeText(done.password).then(() => setCopied(true));
              }}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </Stack>
          <Alert severity="info">This password is not shown again and is never saved in the audit log.</Alert>
          {done.failed.length ? (
            <Alert severity="error">
              Some papers did not upload: {done.failed.join('; ')}. Upload them from the application.
            </Alert>
          ) : null}
          <Typography color="text.secondary">
            The application is now in Pending. Approve stays off until the BMDC certificate, both sides of the NID
            {done.v.isSpecialist ? ' and the specialist degree' : ''} are uploaded.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="contained" onClick={onClose}>
            Done
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate>
        <DialogTitle>Add a doctor</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <Typography variant="body2" color="text.secondary">
            For a doctor who came in person. Check their original papers before you add them.
          </Typography>
          <TextField {...register('fullName')} label="Full name" placeholder="e.g. Nasrin Sultana" autoFocus error={!!formState.errors.fullName} helperText={formState.errors.fullName?.message} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField {...register('phone')} label="Mobile number" placeholder="01711000111" fullWidth error={!!formState.errors.phone} helperText={formState.errors.phone?.message ?? 'They sign in with this'} />
            <TextField {...register('email')} label="Email (optional)" fullWidth error={!!formState.errors.email} helperText={formState.errors.email?.message} />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField {...register('bmdcNumber')} label="BMDC number" placeholder="A-12345" fullWidth error={!!formState.errors.bmdcNumber} helperText={formState.errors.bmdcNumber?.message} />
            <Controller
              control={control}
              name="specialtyId"
              render={({ field }) => (
                <TextField {...field} select label="Specialty" fullWidth error={!!formState.errors.specialtyId} helperText={formState.errors.specialtyId?.message}>
                  {(specialties.data ?? [])
                    .filter((s) => s.active)
                    .map((s) => (
                      <MenuItem key={s.id} value={s.id}>
                        {s.nameEn}
                      </MenuItem>
                    ))}
                </TextField>
              )}
            />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField {...register('experienceYears')} type="number" label="Experience (years)" fullWidth error={!!formState.errors.experienceYears} helperText={formState.errors.experienceYears?.message} />
            <TextField
              {...register('consultationFee')}
              type="number"
              label="Fee"
              fullWidth
              slotProps={{ input: { startAdornment: <InputAdornment position="start">৳</InputAdornment> } }}
              error={!!formState.errors.consultationFee}
              helperText={formState.errors.consultationFee?.message}
            />
          </Stack>
          <Controller
            control={control}
            name="languages"
            render={({ field }) => (
              <Box>
                <FormLabel>Languages</FormLabel>
                <FormGroup row>
                  {LANGUAGES.map((l) => (
                    <FormControlLabel
                      key={l.code}
                      label={l.label}
                      control={
                        <Checkbox
                          checked={field.value?.includes(l.code) ?? false}
                          onChange={(e) => field.onChange(e.target.checked ? [...(field.value ?? []), l.code] : (field.value ?? []).filter((x) => x !== l.code))}
                        />
                      }
                    />
                  ))}
                </FormGroup>
                {formState.errors.languages ? (
                  <Typography variant="caption" color="error">
                    {formState.errors.languages.message}
                  </Typography>
                ) : null}
              </Box>
            )}
          />
          <Controller
            control={control}
            name="isSpecialist"
            render={({ field }) => (
              <FormControlLabel control={<Switch checked={!!field.value} onChange={(e) => field.onChange(e.target.checked)} />} label="Specialist (FCPS, MD, MS…)" />
            )}
          />
          {isSpecialist ? (
            <TextField
              {...register('specialistDegree')}
              label="Specialist degree"
              placeholder="e.g. FCPS (Medicine)"
              error={!!formState.errors.specialistDegree}
              helperText={formState.errors.specialistDegree?.message ?? 'Its certificate is needed before approval'}
            />
          ) : null}
          <TextField
            {...register('temporaryPassword')}
            label="Temporary password"
            error={!!formState.errors.temporaryPassword}
            helperText={formState.errors.temporaryPassword?.message ?? 'The doctor must change it on first login'}
            slotProps={{
              input: {
                sx: { fontFamily: 'monospace' },
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label="Make a new password" onClick={() => setValue('temporaryPassword', temporaryPassword(), { shouldValidate: true })}>
                      <RefreshIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />

          <Box>
            <FormLabel>Papers (you can also add them later)</FormLabel>
            <Stack spacing={1} sx={{ mt: 1 }}>
              {shownPapers.map((kind) => (
                <Stack key={kind} direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Button size="small" variant="outlined" component="label" startIcon={<UploadFileOutlinedIcon />} sx={{ minWidth: 120 }}>
                    {files[kind] ? 'Change' : 'Choose'}
                    <input
                      hidden
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setFiles((x) => ({ ...x, [kind]: file }));
                      }}
                    />
                  </Button>
                  <Typography variant="body2" sx={{ flexGrow: 1 }}>
                    {DOC_LABEL[kind]}
                    <Typography component="span" variant="body2" color="text.secondary">
                      {files[kind] ? ` · ${files[kind]!.name}` : ' · not chosen'}
                    </Typography>
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </Box>

          {error ? <Alert severity="error">{error}</Alert> : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" loading={busy}>
            Add doctor
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
