import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import { Alert, Box, Button, Chip, CircularProgress, Stack, Typography, type ChipProps } from '@mui/material';
import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3, alignItems: { sm: 'flex-end' }, justifyContent: 'space-between' }}>
      <Box>
        <Typography variant="h4" component="h1">
          {title}
        </Typography>
        {subtitle ? (
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      {action}
    </Stack>
  );
}

/** loading / error wrapper for a query */
export function QueryState({ loading, error, onRetry, children }: { loading: boolean; error: Error | null; onRetry: () => void; children: ReactNode }) {
  if (loading) {
    return (
      <Stack sx={{ py: 8, alignItems: 'center' }} spacing={2} role="status">
        <CircularProgress size={32} />
        <Typography color="text.secondary">Loading…</Typography>
      </Stack>
    );
  }
  if (error) {
    return (
      <Alert
        severity="error"
        icon={<ErrorOutlineIcon />}
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            Retry
          </Button>
        }>
        {error.message}
      </Alert>
    );
  }
  return children;
}

/** status = icon + label + color, never color alone (readme §12) */
export function StatusChip({ label, color, icon }: { label: string; color: ChipProps['color']; icon?: ChipProps['icon'] }) {
  return <Chip size="small" variant="outlined" label={label} color={color} icon={icon} />;
}

export function EmptyNote({ icon, title, body }: { icon: ReactNode; title: string; body?: string }) {
  return (
    <Stack sx={{ py: 6, alignItems: 'center', textAlign: 'center', color: 'text.secondary' }} spacing={1}>
      {icon}
      <Typography variant="h6" color="text.primary">
        {title}
      </Typography>
      {body ? <Typography>{body}</Typography> : null}
    </Stack>
  );
}
