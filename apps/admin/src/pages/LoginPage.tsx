import { zodResolver } from '@hookform/resolvers/zod';
import MonitorHeartOutlinedIcon from '@mui/icons-material/MonitorHeartOutlined';
import { Alert, Avatar, Box, Button, Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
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

export function LoginPage() {
  const { session, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  if (session) return <Navigate to={from} replace />;

  const submit = handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: 'background.default', p: 2 }}>
      <Card sx={{ width: '100%', maxWidth: 420 }}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={3} component="form" onSubmit={submit} noValidate>
            <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center' }}>
              <Avatar variant="rounded" sx={{ bgcolor: 'primary.main', width: 52, height: 52 }}>
                <MonitorHeartOutlinedIcon />
              </Avatar>
              <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                Admin console
              </Typography>
              <Typography color="text.secondary">AI Healthcare staff only. Every action is logged.</Typography>
            </Stack>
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
        </CardContent>
      </Card>
    </Box>
  );
}
