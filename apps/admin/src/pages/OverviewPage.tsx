import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import LocalHospitalOutlinedIcon from '@mui/icons-material/LocalHospitalOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import {
  Box,
  Card,
  CardActionArea,
  CardContent,
  FormControlLabel,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { useOverview } from '@/api/queries';
import type { Overview } from '@/api/types';
import { useChartColors } from '@/components/charts';
import { PageHeader, QueryState } from '@/components/common';
import { useAuth } from '@/auth';
import { firstAllowedPath } from '@/layout/AppLayout';
import { fmtNumber, TIME_ZONE } from '@/theme';

const dayLabel = (ymd: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: TIME_ZONE }).format(new Date(`${ymd}T12:00:00Z`));

function Stat({ label, value, icon, to, attention }: { label: string; value: number; icon: ReactNode; to?: string; attention?: boolean }) {
  const body = (
    <CardContent>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: attention ? 'warning.main' : 'primary.main', mb: 1 }}>
        {icon}
        <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
          {label}
        </Typography>
        {to ? <ArrowForwardIcon fontSize="small" sx={{ color: 'text.secondary' }} /> : null}
      </Stack>
      <Typography variant="h4" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }}>
        {fmtNumber(value)}
      </Typography>
      {attention ? (
        <Typography variant="caption" color="warning.main" sx={{ fontWeight: 600 }}>
          Needs review
        </Typography>
      ) : null}
    </CardContent>
  );
  return (
    <Card sx={attention ? { borderColor: 'warning.main' } : undefined}>
      {to ? (
        <CardActionArea component={Link} to={to} aria-label={`${label}: ${value}. Open`}>
          {body}
        </CardActionArea>
      ) : (
        body
      )}
    </Card>
  );
}

function AppointmentsChart({ data }: { data: Overview['appointmentsByDay'] }) {
  const c = useChartColors();
  const [table, setTable] = useState(false);
  const rows = data.map((d) => ({ ...d, label: dayLabel(d.date) }));
  const series = [
    { key: 'completed', name: 'Completed', color: c.series[0] },
    { key: 'cancelled', name: 'Cancelled', color: c.series[1] },
    { key: 'noShow', name: 'No-show', color: c.series[2] },
  ] as const;

  return (
    <Card>
      <CardContent>
        <Stack direction="row" sx={{ alignItems: 'center', mb: 2 }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" component="h2">
              Appointments, last 14 days
            </Typography>
            <Typography variant="body2" color="text.secondary">
              By outcome, per day
            </Typography>
          </Box>
          <FormControlLabel control={<Switch size="small" checked={table} onChange={(e) => setTable(e.target.checked)} />} label="Show table" />
        </Stack>
        {table ? (
          <Box sx={{ maxHeight: 300, overflow: 'auto' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Day</TableCell>
                  {series.map((s) => (
                    <TableCell key={s.key} align="right">
                      {s.name}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.date}>
                    <TableCell>{r.label}</TableCell>
                    {series.map((s) => (
                      <TableCell key={s.key} align="right">
                        {r[s.key]}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        ) : (
          <Box sx={{ height: 300 }} role="img" aria-label="Stacked bar chart of completed, cancelled and no-show appointments per day. Turn on Show table for the numbers.">
            <ResponsiveContainer>
              <BarChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={c.grid} />
                <XAxis dataKey="label" tick={{ fill: c.text, fontSize: 12 }} tickLine={false} axisLine={{ stroke: c.grid }} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} tick={{ fill: c.text, fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: c.grid, opacity: 0.5 }} contentStyle={{ borderRadius: 8 }} />
                <Legend iconType="square" wrapperStyle={{ fontSize: 13 }} />
                {series.map((s, i) => (
                  // 2px surface-colored gap between stacked segments; rounded data-end on the top segment only
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.name}
                    stackId="a"
                    fill={s.color}
                    stroke={c.surface}
                    strokeWidth={2}
                    radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                    maxBarSize={28}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}

/** two small charts, one per measure: patients and doctors differ ~20x, so they never share an axis */
function SignupChart({ title, data, dataKey }: { title: string; data: Overview['signupsByDay']; dataKey: 'patients' | 'doctors' }) {
  const c = useChartColors();
  const rows = data.map((d) => ({ ...d, label: dayLabel(d.date) }));
  const total = data.reduce((s, d) => s + d[dataKey], 0);
  return (
    <Card sx={{ flex: 1, minWidth: 0 }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">
          {title}, last 14 days
        </Typography>
        <Typography variant="h5" component="p" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', mb: 1 }}>
          {fmtNumber(total)}
        </Typography>
        <Box sx={{ height: 120 }} role="img" aria-label={`${title}: ${total} in the last 14 days`}>
          <ResponsiveContainer>
            <LineChart data={rows} margin={{ top: 6, right: 6, left: -28, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={c.grid} />
              <XAxis dataKey="label" tick={{ fill: c.text, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={40} />
              <YAxis allowDecimals={false} tick={{ fill: c.text, fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
              <Tooltip contentStyle={{ borderRadius: 8 }} formatter={(v) => [v, title]} />
              <Line type="monotone" dataKey={dataKey} stroke={c.series[0]} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: c.surface, strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </Box>
      </CardContent>
    </Card>
  );
}

export function OverviewPage() {
  const { can } = useAuth();
  if (can('appointments.view')) return <OverviewContent />;
  const to = firstAllowedPath(can);
  return to && to !== '/' ? <Navigate to={to} replace /> : <PageHeader title="Welcome" subtitle="Your role has no pages yet. Ask an admin for access." />;
}

function OverviewContent() {
  const q = useOverview();
  const t = q.data?.totals;

  return (
    <>
      <PageHeader title="Overview" subtitle="Platform activity at a glance." />
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        {q.data && t ? (
          <Stack spacing={3}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
              <Stat label="Pending doctor verifications" value={t.pendingVerifications} icon={<VerifiedUserOutlinedIcon />} to="/doctors" attention={t.pendingVerifications > 0} />
              <Stat label="Flagged reviews" value={t.flaggedReviews} icon={<RateReviewOutlinedIcon />} to="/reviews" attention={t.flaggedReviews > 0} />
              <Stat label="Open AI safety incidents" value={t.openIncidents} icon={<ReportProblemOutlinedIcon />} to="/ai/incidents" attention={t.openIncidents > 0} />
              <Stat label="Open support tickets" value={t.openTickets} icon={<SupportAgentOutlinedIcon />} to="/support" attention={t.openTickets > 0} />
              <Stat label="Appointments today" value={t.appointmentsToday} icon={<EventAvailableOutlinedIcon />} to="/appointments" />
              <Stat label="Patients" value={t.patients} icon={<GroupOutlinedIcon />} to="/users" />
              <Stat label="Verified doctors" value={t.doctors} icon={<LocalHospitalOutlinedIcon />} to="/users" />
              <Stat label="Active users, last 7 days" value={t.activeUsers7d} icon={<TrendingUpIcon />} />
            </Box>
            <AppointmentsChart data={q.data.appointmentsByDay} />
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
              <SignupChart title="New patients" data={q.data.signupsByDay} dataKey="patients" />
              <SignupChart title="New doctor sign-ups" data={q.data.signupsByDay} dataKey="doctors" />
            </Stack>
          </Stack>
        ) : null}
      </QueryState>
    </>
  );
}
