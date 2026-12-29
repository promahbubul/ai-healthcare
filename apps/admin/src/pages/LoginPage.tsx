import { zodResolver } from '@hookform/resolvers/zod';
import MonitorHeartOutlinedIcon from '@mui/icons-material/MonitorHeartOutlined';
import { Alert, Avatar, Box, Button, Card, CardContent, Link, Stack, TextField, Typography } from '@mui/material';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';

import { USE_MOCK_API } from '@/api/client';
import { DEMO_ADMIN } from '@/api/mock';
import { useAuth } from '@/auth';

const schema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});
type Form = z.infer<typeof schema>;

type Step =
  | { kind: 'password' }
  | { kind: 'code'; mfaToken: string }
  | { kind: 'setup'; secret: string; otpauthUrl: string }
  | { kind: 'recovery'; codes: string[] };

export function LoginPage() {
  const { session, restoring, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ kind: 'password' });
  const { register, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  if (restoring) return null;
  if (session && step.kind !== 'recovery') return <Navigate to={from} replace />;

  const submit = handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      const next = await login(email, password);
      if (next.kind === 'done') navigate(from, { replace: true });
      else setStep(next);
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: 'background.default', p: 2 }}>
      <Card sx={{ width: '100%', maxWidth: 440 }}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', mb: 3 }}>
            <Avatar variant="rounded" sx={{ bgcolor: 'primary.main', width: 52, height: 52 }}>
              <MonitorHeartOutlinedIcon />
            </Avatar>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
              Admin console
            </Typography>
            <Typography color="text.secondary">AI Healthcare staff only. Every action is logged.</Typography>
          </Stack>

          {step.kind === 'password' ? (
            <Stack spacing={3} component="form" onSubmit={submit} noValidate>
              <TextField
                {...register('email')}
                label="Email"
                type="email"
                autoComplete="username"
                autoFocus
                error={!!formState.errors.email}
                helperText={formState.errors.email?.message}
              />
              <TextField
                {...register('password')}
                label="Password"
                type="password"
                autoComplete="current-password"
                error={!!formState.errors.password}
                helperText={formState.errors.password?.message}
              />
              {error ? <Alert severity="error">{error}</Alert> : null}
              <Button type="submit" variant="contained" size="large" loading={formState.isSubmitting}>
                Sign in
              </Button>
              {USE_MOCK_API ? (
                <Alert severity="info" variant="outlined">
                  Demo mode (no API URL set). Sign in with {DEMO_ADMIN.email} / {DEMO_ADMIN.password}
                </Alert>
              ) : null}
            </Stack>
          ) : step.kind === 'code' ? (
            <CodeStep mfaToken={step.mfaToken} onDone={() => navigate(from, { replace: true })} onBack={() => setStep({ kind: 'password' })} />
          ) : step.kind === 'setup' ? (
            <SetupStep secret={step.secret} otpauthUrl={step.otpauthUrl} onEnabled={(codes) => setStep({ kind: 'recovery', codes })} />
          ) : (
            <RecoveryStep codes={step.codes} onDone={() => navigate(from, { replace: true })} />
          )}
        </CardContent>
      </Card>
    </Box>
  );
}

function CodeStep({ mfaToken, onDone, onBack }: { mfaToken: string; onDone: () => void; onBack: () => void }) {
  const { verifyCode } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyCode(mfaToken, code);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Stack spacing={3} component="form" onSubmit={(e) => void submit(e)} noValidate>
      <Typography>Enter the 6-digit code from your authenticator app. Lost your phone? Use one of your recovery codes.</Typography>
      <TextField
        label="Code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoFocus
        autoComplete="one-time-code"
        slotProps={{ htmlInput: { inputMode: 'text', maxLength: 20 } }}
      />
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Button type="submit" variant="contained" size="large" loading={busy} disabled={code.trim().length < 6}>
        Verify
      </Button>
      <Button onClick={onBack}>Back</Button>
    </Stack>
  );
}

function SetupStep({ secret, otpauthUrl, onEnabled }: { secret: string; otpauthUrl: string; onEnabled: (codes: string[]) => void }) {
  const { enableMfa } = useAuth();
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void QRCode.toDataURL(otpauthUrl, { margin: 1, width: 200 }).then((url) => {
      if (alive) setQr(url);
    });
    return () => {
      alive = false;
    };
  }, [otpauthUrl]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onEnabled(await enableMfa(code));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2.5} component="form" onSubmit={(e) => void submit(e)} noValidate>
      <Alert severity="info">Admins must use two-factor sign-in. Set it up once; after that you enter a code each time you sign in.</Alert>
      <Typography>
        1. Open an authenticator app (Google Authenticator, Microsoft Authenticator…) and scan this code.
      </Typography>
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }}>
        {qr ? <img src={qr} width={200} height={200} alt="QR code for your authenticator app" /> : null}
      </Box>
      <Typography variant="body2" color="text.secondary">
        Can’t scan? Type this key into the app:{' '}
        <Box component="code" sx={{ fontFamily: 'monospace', wordBreak: 'break-all', color: 'text.primary' }}>
          {secret.replace(/(.{4})/g, '$1 ').trim()}
        </Box>
      </Typography>
      <Typography>2. Enter the 6-digit code the app shows.</Typography>
      <TextField
        label="Code"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        autoComplete="one-time-code"
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }}
      />
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Button type="submit" variant="contained" size="large" loading={busy} disabled={code.length !== 6}>
        Turn on two-factor sign-in
      </Button>
    </Stack>
  );
}

function RecoveryStep({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { finishSetup } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = codes.join('\n');
  const download = `data:text/plain;charset=utf-8,${encodeURIComponent(`AI Healthcare admin recovery codes\n\n${text}\n`)}`;

  const done = async () => {
    setBusy(true);
    setError(null);
    try {
      await finishSetup();
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2.5}>
      <Alert severity="success">Two-factor sign-in is on.</Alert>
      <Typography>
        Save these recovery codes somewhere safe. Each one works once, if you lose your phone. They are shown only now.
      </Typography>
      <Box
        component="pre"
        sx={{ m: 0, p: 2, borderRadius: 1, bgcolor: 'action.hover', fontFamily: 'monospace', columns: 2, textAlign: 'center' }}>
        {text}
      </Box>
      <Stack direction="row" spacing={1}>
        <Button variant="outlined" onClick={() => void navigator.clipboard.writeText(text)}>
          Copy
        </Button>
        <Button variant="outlined" component={Link} href={download} download="recovery-codes.txt">
          Download
        </Button>
      </Stack>
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Button variant="contained" size="large" loading={busy} onClick={() => void done()}>
        I saved them, continue
      </Button>
    </Stack>
  );
}
