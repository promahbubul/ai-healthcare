import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import LibraryBooksOutlinedIcon from '@mui/icons-material/LibraryBooksOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import MonitorHeartOutlinedIcon from '@mui/icons-material/MonitorHeartOutlined';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import SmsOutlinedIcon from '@mui/icons-material/SmsOutlined';
import StoreOutlinedIcon from '@mui/icons-material/StoreOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useColorScheme, useTheme } from '@mui/material/styles';
import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';

import { USE_MOCK_API } from '@/api/client';
import { useOverview } from '@/api/queries';
import type { Permission } from '@/api/types';
import { useAuth } from '@/auth';

const WIDTH = 248;

type BadgeKey = 'verifications' | 'reviews' | 'tickets' | 'incidents';
type NavItem = { to: string; need: Permission; label: string; icon: ReactNode; badge?: BadgeKey };
const NAV: { group: string | null; items: NavItem[] }[] = [
  { group: null, items: [{ to: '/', need: 'appointments.view', label: 'Overview', icon: <DashboardOutlinedIcon /> }] },
  {
    group: 'Operations',
    items: [
      { to: '/users', need: 'users.view', label: 'Users', icon: <PeopleAltOutlinedIcon /> },
      { to: '/appointments', need: 'appointments.view', label: 'Appointments', icon: <EventNoteOutlinedIcon /> },
      { to: '/payments', need: 'payments.manage', label: 'Payments', icon: <PaymentsOutlinedIcon /> },
      { to: '/support', need: 'support.handle', label: 'Support tickets', icon: <SupportAgentOutlinedIcon />, badge: 'tickets' },
      { to: '/clinics', need: 'clinics.manage', label: 'Clinics & specialties', icon: <StoreOutlinedIcon /> },
    ],
  },
  {
    group: 'Trust & safety',
    items: [
      { to: '/doctors', need: 'doctors.verify', label: 'Doctor verification', icon: <VerifiedUserOutlinedIcon />, badge: 'verifications' },
      { to: '/reviews', need: 'reviews.moderate', label: 'Review moderation', icon: <RateReviewOutlinedIcon />, badge: 'reviews' },
    ],
  },
  {
    group: 'AI',
    items: [
      { to: '/ai/incidents', need: 'ai.incidents.manage', label: 'Safety incidents', icon: <ReportProblemOutlinedIcon />, badge: 'incidents' },
      { to: '/ai/sources', need: 'ai.sources.manage', label: 'Knowledge sources', icon: <LibraryBooksOutlinedIcon /> },
    ],
  },
  {
    group: 'Configuration',
    items: [
      { to: '/notifications', need: 'notifications.manage', label: 'Notification templates', icon: <NotificationsOutlinedIcon /> },
      { to: '/settings', need: 'settings.manage', label: 'Feature flags & settings', icon: <TuneOutlinedIcon /> },
      { to: '/sms', need: 'settings.manage', label: 'SMS & phone codes', icon: <SmsOutlinedIcon /> },
      { to: '/roles', need: 'roles.manage', label: 'Roles & permissions', icon: <AdminPanelSettingsOutlinedIcon /> },
      { to: '/audit', need: 'audit.view', label: 'Audit log', icon: <FactCheckOutlinedIcon /> },
    ],
  },
];

/** the first page this person may open (support staff without appointment access skip the overview) */
export function firstAllowedPath(can: (p: Permission) => boolean): string | null {
  for (const section of NAV) for (const item of section.items) if (can(item.need)) return item.to;
  return null;
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { can } = useAuth();
  const { data } = useOverview(can('appointments.view'));
  const { pathname } = useLocation();
  const t = data?.totals;
  const count = (b?: BadgeKey) =>
    !t || !b ? 0 : { verifications: t.pendingVerifications, reviews: t.flaggedReviews, tickets: t.openTickets, incidents: t.openIncidents }[b];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ gap: 1.5 }}>
        <Avatar variant="rounded" sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', width: 34, height: 34 }}>
          <MonitorHeartOutlinedIcon fontSize="small" />
        </Avatar>
        <Box>
          <Typography sx={{ fontWeight: 700, lineHeight: 1.2 }}>AI Healthcare</Typography>
          <Typography variant="caption" color="text.secondary">
            Admin console
          </Typography>
        </Box>
      </Toolbar>
      <Divider />
      <Box component="nav" aria-label="Main" sx={{ overflowY: 'auto' }}>
        {NAV.map((section) => ({ ...section, items: section.items.filter((i) => can(i.need)) }))
          .filter((section) => section.items.length)
          .map((section) => (
          <List
            key={section.group ?? 'top'}
            dense
            sx={{ px: 1, py: 0.5 }}
            subheader={
              section.group ? (
                <ListSubheader disableSticky sx={{ lineHeight: '32px', bgcolor: 'transparent', fontWeight: 700, letterSpacing: 0.3 }}>
                  {section.group}
                </ListSubheader>
              ) : undefined
            }>
            {section.items.map((item) => {
              const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
              const n = count(item.badge);
              return (
                <ListItemButton
                  key={item.to}
                  component={NavLink}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  selected={active}
                  aria-current={active ? 'page' : undefined}
                  sx={{ borderRadius: 2, mb: 0.25 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <Badge color="error" badgeContent={n} max={99}>
                      {item.icon}
                    </Badge>
                  </ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              );
            })}
          </List>
        ))}
      </Box>
      <Box sx={{ flexGrow: 1 }} />
      <Typography variant="caption" color="text.secondary" sx={{ px: 2.5, pb: 2 }}>
        Clinical records are not shown here. Access to patient data is logged.
      </Typography>
    </Box>
  );
}

export function AppLayout() {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const [open, setOpen] = useState(false);
  const { session, logout } = useAuth();
  const { mode, systemMode, setMode } = useColorScheme();
  const dark = (mode === 'system' ? systemMode : mode) === 'dark';

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        color="inherit"
        sx={{ width: { md: `calc(100% - ${WIDTH}px)` }, ml: { md: `${WIDTH}px` }, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Toolbar sx={{ gap: 1 }}>
          {!wide ? (
            <IconButton edge="start" onClick={() => setOpen(true)} aria-label="Open menu">
              <MenuIcon />
            </IconButton>
          ) : null}
          {USE_MOCK_API ? <Chip size="small" color="warning" variant="outlined" label="Demo data" /> : null}
          <Box sx={{ flexGrow: 1 }} />
          <Tooltip title={dark ? 'Light mode' : 'Dark mode'}>
            <IconButton onClick={() => setMode(dark ? 'light' : 'dark')} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
              {dark ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
            </IconButton>
          </Tooltip>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', display: { xs: 'none', sm: 'flex' } }}>
            <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: 14 }}>{session?.name.slice(0, 1)}</Avatar>
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }}>
                {session?.name}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {session?.email}
              </Typography>
            </Box>
          </Stack>
          <Tooltip title="Sign out">
            <IconButton onClick={logout} aria-label="Sign out">
              <LogoutIcon />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box component="aside" sx={{ width: { md: WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={wide ? 'permanent' : 'temporary'}
          open={wide || open}
          onClose={() => setOpen(false)}
          ModalProps={{ keepMounted: true }}
          slotProps={{ paper: { sx: { width: WIDTH, boxSizing: 'border-box' } } }}>
          <Sidebar onNavigate={() => setOpen(false)} />
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, sm: 3 }, maxWidth: 1400 }}>
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
}
