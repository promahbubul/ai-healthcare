import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField, Typography } from '@mui/material';
import { useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

const schema = z.object({
  reason: z.string().trim().min(10, 'Write at least 10 characters so the audit log explains the decision').max(500, 'Keep it under 500 characters'),
});
type Form = z.infer<typeof schema>;

/**
 * Every admin decision needs a written reason; it is stored in the audit log (readme §2).
 * `confirm` adds a required checkbox, e.g. "I checked the flagged mismatches myself".
 */
export function ReasonDialog({
  open,
  title,
  description,
  actionLabel,
  danger,
  confirm,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  actionLabel: string;
  danger?: boolean;
  confirm?: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<unknown>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const { register, handleSubmit, reset, formState } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { reason: '' } });

  useEffect(() => {
    if (open) {
      reset({ reason: '' });
      setError(null);
      setChecked(false);
    }
  }, [open, reset]);

  const submit = handleSubmit(async ({ reason }) => {
    setError(null);
    try {
      await onSubmit(reason);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <Dialog open={open} onClose={formState.isSubmitting ? undefined : onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2 }}>
          {description ? <Typography color="text.secondary">{description}</Typography> : null}
          <TextField
            {...register('reason')}
            label="Reason (saved in the audit log)"
            multiline
            minRows={3}
            autoFocus
            error={!!formState.errors.reason}
            helperText={formState.errors.reason?.message ?? ' '}
          />
          {confirm ? (
            <FormControlLabel control={<Checkbox checked={checked} onChange={(e) => setChecked(e.target.checked)} />} label={confirm} />
          ) : null}
          {error ? <Alert severity="error">{error}</Alert> : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={formState.isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" color={danger ? 'error' : 'primary'} loading={formState.isSubmitting} disabled={!!confirm && !checked}>
            {actionLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
