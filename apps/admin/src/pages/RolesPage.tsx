import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Divider,
  FormControlLabel,
  List,
  ListItem,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';

import { useRoles, useSetRolePermissions } from '@/api/queries';
import type { AdminRole, Permission } from '@/api/types';
import { PageHeader, QueryState } from '@/components/common';
import { ReasonDialog } from '@/components/ReasonDialog';
import { useToast } from '@/components/useToast';
import { PERMISSIONS } from '@/labels';

function RoleDetail({ role, onSaved }: { role: AdminRole; onSaved: (m: string) => void }) {
  const save = useSetRolePermissions();
  const [draft, setDraft] = useState<Permission[]>(role.permissions);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => setDraft(role.permissions), [role]);

  const changed = draft.length !== role.permissions.length || draft.some((p) => !role.permissions.includes(p));
  const addedSensitive = PERMISSIONS.filter((p) => p.sensitive && draft.includes(p.key) && !role.permissions.includes(p.key));
  const toggle = (p: Permission) => setDraft((d) => (d.includes(p) ? d.filter((x) => x !== p) : [...d, p]));

  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 2 }}>
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="h6" component="h2">
              {role.name}
            </Typography>
            {role.locked ? <Chip size="small" icon={<LockOutlinedIcon />} label="Cannot be changed" variant="outlined" /> : null}
          </Stack>
          <Typography color="text.secondary">{role.description}</Typography>
        </Box>

        <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { md: '1fr 1fr' } }}>
          {PERMISSIONS.map((p) => (
            <FormControlLabel
              key={p.key}
              sx={{ alignItems: 'flex-start', m: 0, py: 0.5 }}
              control={<Checkbox checked={draft.includes(p.key)} onChange={() => toggle(p.key)} disabled={role.locked} sx={{ mt: -0.75 }} />}
              label={
                <Box>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {p.label}
                    </Typography>
                    {p.sensitive ? (
                      <Tooltip title="Sensitive: give only to people who need it">
                        <WarningAmberIcon color="warning" sx={{ fontSize: 16 }} aria-label="Sensitive" />
                      </Tooltip>
                    ) : null}
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {p.description}
                  </Typography>
                </Box>
              }
            />
          ))}
        </Box>

        {!role.locked ? (
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
            <Button disabled={!changed} onClick={() => setDraft(role.permissions)}>
              Undo changes
            </Button>
            <Button variant="contained" disabled={!changed} onClick={() => setConfirming(true)}>
              Save permissions
            </Button>
          </Stack>
        ) : null}

        <Divider />
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Members ({role.members.length})
          </Typography>
          {role.members.length ? (
            <List dense disablePadding>
              {role.members.map((m) => (
                <ListItem key={m.id} disableGutters>
                  <ListItemAvatar>
                    <Avatar sx={{ width: 32, height: 32, fontSize: 14 }}>{m.name.replace(/^Dr\.\s*/, '').slice(0, 1)}</Avatar>
                  </ListItemAvatar>
                  <ListItemText primary={m.name} secondary={m.email} />
                </ListItem>
              ))}
            </List>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Nobody has this role yet.
            </Typography>
          )}
        </Box>
      </CardContent>

      <ReasonDialog
        open={confirming}
        title={`Change permissions of ${role.name}?`}
        description={`This applies to ${role.members.length} ${role.members.length === 1 ? 'person' : 'people'} the next time they load a page.`}
        actionLabel="Save permissions"
        confirm={addedSensitive.length ? `I understand this adds sensitive access: ${addedSensitive.map((p) => p.label).join(', ')}` : undefined}
        onClose={() => setConfirming(false)}
        onSubmit={async (reason) => {
          await save.mutateAsync({ id: role.id, permissions: draft, reason });
          onSaved(`${role.name} updated`);
        }}
      />
    </Card>
  );
}

export function RolesPage() {
  const q = useRoles();
  const [toast, notify] = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = q.data?.find((r) => r.id === selectedId) ?? q.data?.[0] ?? null;

  return (
    <>
      <PageHeader title="Roles & permissions" subtitle="What each kind of admin can do. Give people the smallest role that covers their job." />
      <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
        The API checks these permissions on every request. Hiding a page here is not what protects the data (readme §2).
      </Alert>
      <QueryState loading={q.isPending} error={q.error} onRetry={() => q.refetch()}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '300px 1fr' }, alignItems: 'start' }}>
          <Card>
            <List disablePadding aria-label="Roles">
              {(q.data ?? []).map((r, i) => (
                <Box key={r.id}>
                  {i ? <Divider /> : null}
                  <ListItemButton selected={selected?.id === r.id} onClick={() => setSelectedId(r.id)}>
                    <ListItemText primary={r.name} secondary={`${r.permissions.length} permissions · ${r.members.length} ${r.members.length === 1 ? 'member' : 'members'}`} />
                    {r.locked ? <LockOutlinedIcon fontSize="small" color="action" titleAccess="Locked" /> : null}
                  </ListItemButton>
                </Box>
              ))}
            </List>
          </Card>
          {selected ? <RoleDetail key={selected.id} role={selected} onSaved={notify} /> : null}
        </Box>
      </QueryState>
      {toast}
    </>
  );
}
