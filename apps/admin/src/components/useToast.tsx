import { Alert, Snackbar } from '@mui/material';
import { useState } from 'react';

/** success message after an action: `const [toast, show] = useToast(); ... {toast}` */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const toast = (
    <Snackbar open={!!msg} autoHideDuration={3000} onClose={() => setMsg(null)}>
      <Alert severity="success" variant="filled" onClose={() => setMsg(null)}>
        {msg}
      </Alert>
    </Snackbar>
  );
  return [toast, setMsg] as const;
}
